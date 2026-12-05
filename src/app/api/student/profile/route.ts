import { NextRequest, NextResponse } from "next/server";
import { getPool, initDb } from "@/lib/db";
import mysql from "mysql2/promise";

export async function POST(request: NextRequest) {
  try {
    const sessionCookie = request.cookies.get("yet_student_session");

    if (!sessionCookie || !sessionCookie.value) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    let tokenData: {
      studentId?: number;
      email?: string;
    };
    try {
      const decoded = Buffer.from(sessionCookie.value, "base64url").toString("utf-8");
      tokenData = JSON.parse(decoded);
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid session. Please sign in again." },
        { status: 401 }
      );
    }

    if (!tokenData || (!tokenData.studentId && !tokenData.email)) {
      return NextResponse.json(
        { success: false, error: "Invalid session token." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      highestQualification,
      streamSpecialization,
      collegeUniversity,
      passingYear,
      scorePercentage,
      addressLine,
      city,
      state,
      pincode,
    } = body;

    // Validation
    if (!highestQualification || !highestQualification.trim()) {
      return NextResponse.json(
        { success: false, error: "Please select your highest educational qualification." },
        { status: 400 }
      );
    }
    if (!city || !city.trim()) {
      return NextResponse.json(
        { success: false, error: "Please enter your City / District." },
        { status: 400 }
      );
    }
    if (!state || !state.trim()) {
      return NextResponse.json(
        { success: false, error: "Please select your State." },
        { status: 400 }
      );
    }
    if (!pincode || pincode.trim().length < 6) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 6-digit PIN code." },
        { status: 400 }
      );
    }

    try {
      await initDb();
    } catch (dbInitErr) {
      console.warn("DB init notice in profile route:", dbInitErr);
    }

    const pool = await getPool();

    const updateQuery = tokenData.studentId
      ? `UPDATE students SET highest_qualification = ?, stream_specialization = ?, college_university = ?, passing_year = ?, score_percentage = ?, address_line = ?, city = ?, state = ?, pincode = ?, is_profile_completed = 1 WHERE id = ?`
      : `UPDATE students SET highest_qualification = ?, stream_specialization = ?, college_university = ?, passing_year = ?, score_percentage = ?, address_line = ?, city = ?, state = ?, pincode = ?, is_profile_completed = 1 WHERE LOWER(email) = ?`;

    const updateParams: (string | number | null)[] = [
      highestQualification.trim(),
      streamSpecialization?.trim() || null,
      collegeUniversity?.trim() || null,
      passingYear?.trim() || null,
      scorePercentage?.trim() || null,
      addressLine?.trim() || null,
      city.trim(),
      state.trim(),
      pincode.trim(),
      tokenData.studentId ? tokenData.studentId : tokenData.email!.toLowerCase(),
    ];

    await pool.query(updateQuery, updateParams);

    // Query updated student record
    let selectQuery =
      "SELECT id, name, email, phone, target_exam, pass_tier, is_profile_completed, highest_qualification, stream_specialization, college_university, passing_year, score_percentage, address_line, city, state, pincode FROM students WHERE id = ? LIMIT 1";
    let selectParams: (string | number)[] = [tokenData.studentId!];
    if (!tokenData.studentId && tokenData.email) {
      selectQuery =
        "SELECT id, name, email, phone, target_exam, pass_tier, is_profile_completed, highest_qualification, stream_specialization, college_university, passing_year, score_percentage, address_line, city, state, pincode FROM students WHERE LOWER(email) = ? LIMIT 1";
      selectParams = [tokenData.email.toLowerCase()];
    }

    const [rows] = await pool.query<mysql.RowDataPacket[]>(selectQuery, selectParams);
    const updatedStudent = rows && rows.length > 0 ? rows[0] : null;

    return NextResponse.json({
      success: true,
      message: "Student educational and address profile completed successfully.",
      user: updatedStudent
        ? {
            id: updatedStudent.id,
            name: updatedStudent.name,
            email: updatedStudent.email,
            phone: updatedStudent.phone,
            targetExam: updatedStudent.target_exam,
            passTier: updatedStudent.pass_tier || "Free Starter",
            isProfileCompleted: true,
            highestQualification: updatedStudent.highest_qualification,
            streamSpecialization: updatedStudent.stream_specialization,
            collegeUniversity: updatedStudent.college_university,
            passingYear: updatedStudent.passing_year,
            scorePercentage: updatedStudent.score_percentage,
            addressLine: updatedStudent.address_line,
            city: updatedStudent.city,
            state: updatedStudent.state,
            pincode: updatedStudent.pincode,
          }
        : null,
    });
  } catch (error: unknown) {
    console.error("Profile update API error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update profile details. Please try again." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const sessionCookie = request.cookies.get("yet_student_session");
    if (!sessionCookie || !sessionCookie.value) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    let tokenData: { studentId?: number; email?: string };
    try {
      const decoded = Buffer.from(sessionCookie.value, "base64url").toString("utf-8");
      tokenData = JSON.parse(decoded);
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid session. Please sign in again." },
        { status: 401 }
      );
    }

    if (!tokenData || (!tokenData.studentId && !tokenData.email)) {
      return NextResponse.json(
        { success: false, error: "Invalid session token." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const targetExam = String(body.targetExam ?? "").trim();
    const rawLang = String(body.preferredLanguage ?? "English").trim();
    const preferredLanguage = rawLang === "Hindi" ? "Hindi" : "English";

    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid full name (at least 2 characters)." },
        { status: 400 }
      );
    }

    try {
      await initDb();
    } catch {
      // safe fallback
    }

    const pool = await getPool();
    if (tokenData.studentId) {
      await pool.query(
        "UPDATE students SET name = ?, target_exam = COALESCE(NULLIF(?, ''), target_exam), preferred_language = ? WHERE id = ?",
        [name, targetExam, preferredLanguage, tokenData.studentId]
      );
    } else if (tokenData.email) {
      await pool.query(
        "UPDATE students SET name = ?, target_exam = COALESCE(NULLIF(?, ''), target_exam), preferred_language = ? WHERE LOWER(email) = ?",
        [name, targetExam, preferredLanguage, tokenData.email.toLowerCase()]
      );
    }

    const selectQuery = tokenData.studentId
      ? "SELECT id, name, email, phone, target_exam, pass_tier, preferred_language FROM students WHERE id = ? LIMIT 1"
      : "SELECT id, name, email, phone, target_exam, pass_tier, preferred_language FROM students WHERE LOWER(email) = ? LIMIT 1";
    const selectParam = tokenData.studentId
      ? tokenData.studentId
      : tokenData.email!.toLowerCase();

    const [rows] = await pool.query<mysql.RowDataPacket[]>(selectQuery, [selectParam]);
    const updated = rows[0] || null;

    return NextResponse.json({
      success: true,
      message: "Preferences saved to database.",
      user: updated
        ? {
            id: updated.id,
            name: updated.name,
            email: updated.email,
            phone: updated.phone,
            targetExam: updated.target_exam,
            passTier: updated.pass_tier || "Free Starter",
            preferredLanguage: updated.preferred_language || "English",
          }
        : null,
    });
  } catch (error: unknown) {
    console.error("PATCH /api/student/profile error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save preferences." },
      { status: 500 }
    );
  }
}
