import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { getPool, hashPassword, initDb, verifyPassword } from "@/lib/db";
import { verifyStudentSession } from "@/lib/studentAuth";

export async function POST(request: NextRequest) {
  try {
    const student = await verifyStudentSession(request);
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const currentPassword = String(body.currentPassword ?? "");
    const newPassword = String(body.newPassword ?? "");

    if (!currentPassword) {
      return NextResponse.json(
        { success: false, error: "Please enter your current password." },
        { status: 400 }
      );
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: "New password must be at least 6 characters long." },
        { status: 400 }
      );
    }
    if (newPassword === currentPassword) {
      return NextResponse.json(
        { success: false, error: "New password must be different from current password." },
        { status: 400 }
      );
    }

    await initDb();
    const pool = await getPool();

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT password_hash FROM students WHERE id = ? LIMIT 1",
      [student.id]
    );
    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Student account not found." },
        { status: 404 }
      );
    }

    const storedHash = String(rows[0].password_hash || "");
    if (!verifyPassword(currentPassword, storedHash)) {
      return NextResponse.json(
        { success: false, error: "Current password is incorrect." },
        { status: 403 }
      );
    }

    const updatedHash = hashPassword(newPassword);
    await pool.query("UPDATE students SET password_hash = ? WHERE id = ?", [
      updatedHash,
      student.id,
    ]);

    return NextResponse.json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (error: unknown) {
    console.error("POST /api/student/password error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update password." },
      { status: 500 }
    );
  }
}
