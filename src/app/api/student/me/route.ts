import { NextRequest, NextResponse } from "next/server";
import { getPool, initDb } from "@/lib/db";
import mysql from "mysql2/promise";

export async function GET(request: NextRequest) {
  try {
    const sessionCookie = request.cookies.get("yet_student_session");

    if (!sessionCookie || !sessionCookie.value) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 401 }
      );
    }

    let tokenData: {
      studentId?: number;
      email?: string;
      name?: string;
    };
    try {
      const decoded = Buffer.from(sessionCookie.value, "base64url").toString("utf-8");
      tokenData = JSON.parse(decoded);
    } catch {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 401 }
      );
    }

    if (!tokenData || (!tokenData.studentId && !tokenData.email)) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 401 }
      );
    }

    try {
      await initDb();
    } catch {
      // safe fallback
    }

    const pool = await getPool();
    let query =
      "SELECT id, name, email, phone, target_exam, pass_tier, preferred_language, is_profile_completed, highest_qualification, stream_specialization, college_university, passing_year, score_percentage, address_line, city, state, pincode, created_at FROM students WHERE id = ? LIMIT 1";
    let params: (string | number)[] = [tokenData.studentId!];

    if (!tokenData.studentId && tokenData.email) {
      query =
        "SELECT id, name, email, phone, target_exam, pass_tier, preferred_language, is_profile_completed, highest_qualification, stream_specialization, college_university, passing_year, score_percentage, address_line, city, state, pincode, created_at FROM students WHERE LOWER(email) = ? LIMIT 1";
      params = [tokenData.email.toLowerCase()];
    }

    const [rows] = await pool.query<mysql.RowDataPacket[]>(query, params);

    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 401 }
      );
    }

    const student = rows[0];

    return NextResponse.json({
      authenticated: true,
      user: {
        id: student.id,
        name: student.name,
        email: student.email,
        phone: student.phone,
        targetExam: student.target_exam,
        passTier: student.pass_tier || "Free Starter",
        preferredLanguage: student.preferred_language || "English",
        isProfileCompleted: Boolean(student.is_profile_completed),
        highestQualification: student.highest_qualification || "",
        streamSpecialization: student.stream_specialization || "",
        collegeUniversity: student.college_university || "",
        passingYear: student.passing_year || "",
        scorePercentage: student.score_percentage || "",
        addressLine: student.address_line || "",
        city: student.city || "",
        state: student.state || "",
        pincode: student.pincode || "",
        createdAt: student.created_at,
      },
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error &&
      typeof (error as { digest?: unknown }).digest === "string" &&
      (error as { digest: string }).digest.startsWith("NEXT_")
    ) {
      throw error;
    }
    console.error("Student verify API error:", error);
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 500 }
    );
  }
}
