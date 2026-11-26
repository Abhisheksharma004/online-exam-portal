import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPool, initDb, verifyPassword } from "@/lib/db";
import mysql from "mysql2/promise";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || typeof email !== "string" || !email.trim()) {
      return NextResponse.json(
        { success: false, error: "Please enter your registered email address." },
        { status: 400 }
      );
    }

    if (!password || typeof password !== "string") {
      return NextResponse.json(
        { success: false, error: "Please enter your password." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Ensure database & students table are created
    try {
      await initDb();
    } catch (dbInitErr) {
      console.error("Database initialization error:", dbInitErr);
      return NextResponse.json(
        {
          success: false,
          error: "Database connection failed. Please ensure MySQL service is running.",
        },
        { status: 500 }
      );
    }

    const pool = await getPool();

    // 2. Query student from MySQL database
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id, name, email, phone, target_exam, password_hash, pass_tier FROM students WHERE LOWER(email) = ? LIMIT 1",
      [cleanEmail]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "No account found with this email. Please register first." },
        { status: 401 }
      );
    }

    const student = rows[0];

    // 3. Verify password
    const isPasswordValid = verifyPassword(password, student.password_hash);
    if (!isPasswordValid) {
      return NextResponse.json(
        { success: false, error: "Incorrect password. Please try again." },
        { status: 401 }
      );
    }

    // 4. Create session token
    const tokenPayload = {
      studentId: student.id,
      name: student.name,
      email: student.email,
      phone: student.phone,
      targetExam: student.target_exam,
      role: "student",
      loginTime: Date.now(),
    };
    const sessionToken = Buffer.from(JSON.stringify(tokenPayload)).toString("base64url");

    // 5. Set session cookie (Supports both HTTPS and plain HTTP over IP address)
    const isHttps =
      request.nextUrl.protocol === "https:" ||
      request.headers.get("x-forwarded-proto") === "https";

    const cookieStore = await cookies();
    cookieStore.set("yet_student_session", sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return NextResponse.json({
      success: true,
      message: "Student authenticated successfully.",
      user: {
        id: student.id,
        name: student.name,
        email: student.email,
        phone: student.phone,
        targetExam: student.target_exam,
        passTier: student.pass_tier || "Free Starter",
      },
    });
  } catch (error: unknown) {
    console.error("Student login API error:", error);
    const errorMsg = error instanceof Error ? error.message : "Internal Server Error";
    return NextResponse.json(
      { success: false, error: `Login failed: ${errorMsg}` },
      { status: 500 }
    );
  }
}
