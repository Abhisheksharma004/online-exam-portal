import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPool, initDb, hashPassword } from "@/lib/db";
import mysql from "mysql2/promise";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, phone, targetExam, password } = body;

    // Validation
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid full name (minimum 2 characters)." },
        { status: 400 }
      );
    }

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!phone || typeof phone !== "string" || phone.trim().length < 10) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    if (!password || typeof password !== "string" || password.length < 6) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const cleanTargetExam = (typeof targetExam === "string" && targetExam.trim()) || "SSC CGL";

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

    // 2. Check if student email is already registered
    const [existingRows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id FROM students WHERE LOWER(email) = ? LIMIT 1",
      [cleanEmail]
    );

    if (existingRows && existingRows.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "An account with this email address already exists. Please Sign In.",
        },
        { status: 409 }
      );
    }

    // 3. Hash password with PBKDF2 (SHA-512) and insert into MySQL
    const passwordHash = hashPassword(password);

    const [insertResult] = await pool.query<mysql.ResultSetHeader>(
      "INSERT INTO students (name, email, phone, target_exam, password_hash) VALUES (?, ?, ?, ?, ?)",
      [cleanName, cleanEmail, cleanPhone, cleanTargetExam, passwordHash]
    );

    // 4. Create session token
    const tokenPayload = {
      studentId: insertResult.insertId,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      targetExam: cleanTargetExam,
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
      message: "Student account created successfully in MySQL database.",
      user: {
        id: insertResult.insertId,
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
