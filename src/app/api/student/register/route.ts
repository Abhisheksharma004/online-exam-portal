import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import mysql from "mysql2/promise";
import { getPool, hashPassword, initDb } from "@/lib/db";
import { isHttpsRequest } from "@/lib/adminAuth";
import {
  validateRegistrationFields,
  verifyStudentRegistrationOtp,
} from "@/lib/studentRegistration";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const validation = validateRegistrationFields(body);
    if (!validation.ok) {
      return validation.response;
    }

    const {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      targetExam: cleanTargetExam,
      password,
    } = validation.data;

    try {
      await initDb();
    } catch (dbInitErr) {
      console.error("Database initialization error:", dbInitErr);
      return NextResponse.json(
        {
          success: false,
          error: "Database connection failed. Please try again shortly.",
        },
        { status: 500 }
      );
    }

    const otpCheck = await verifyStudentRegistrationOtp(cleanEmail, body.otp);
    if (!otpCheck.ok) {
      return NextResponse.json(
        { success: false, error: otpCheck.error },
        { status: otpCheck.status }
      );
    }

    const pool = await getPool();
    const conn = await pool.getConnection();
    let insertedStudentId = 0;

    try {
      await conn.beginTransaction();

      const [existingRows] = await conn.query<mysql.RowDataPacket[]>(
        "SELECT id FROM students WHERE LOWER(email) = ? LIMIT 1",
        [cleanEmail]
      );

      if (existingRows && existingRows.length > 0) {
        await conn.rollback();
        return NextResponse.json(
          {
            success: false,
            error: "An account with this email address already exists. Please Sign In.",
          },
          { status: 409 }
        );
      }

      const passwordHash = hashPassword(password);
      const [insertResult] = await conn.query<mysql.ResultSetHeader>(
        "INSERT INTO students (name, email, phone, target_exam, password_hash) VALUES (?, ?, ?, ?, ?)",
        [cleanName, cleanEmail, cleanPhone, cleanTargetExam, passwordHash]
      );
      insertedStudentId = insertResult.insertId;

      await conn.query(
        "UPDATE student_registration_otps SET used_at = NOW() WHERE LOWER(email) = ? AND used_at IS NULL",
        [cleanEmail]
      );

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const tokenPayload = {
      studentId: insertedStudentId,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      targetExam: cleanTargetExam,
      role: "student",
      loginTime: Date.now(),
    };
    const sessionToken = Buffer.from(JSON.stringify(tokenPayload)).toString("base64url");

    const cookieStore = await cookies();
    cookieStore.set("yet_student_session", sessionToken, {
      httpOnly: true,
      secure: isHttpsRequest(request),
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return NextResponse.json({
      success: true,
      message: "Email verified and student account created successfully.",
      user: {
        id: insertedStudentId,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        targetExam: cleanTargetExam,
        passTier: "Free Starter",
      },
    });
  } catch (error: unknown) {
    console.error("Student registration error:", error);
    const errorMsg = error instanceof Error ? error.message : "Internal Server Error";
    return NextResponse.json(
      { success: false, error: `Registration failed: ${errorMsg}` },
      { status: 500 }
    );
  }
}
