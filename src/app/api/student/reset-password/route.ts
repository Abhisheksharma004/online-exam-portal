import { NextRequest, NextResponse } from "next/server";
import { getPool, hashPassword } from "@/lib/db";
import { validateActiveResetOtp } from "@/lib/studentOtpReset";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";

    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: "New password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const result = await validateActiveResetOtp(body?.email, body?.otp);
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status }
      );
    }

    const pool = await getPool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const nextHash = hashPassword(newPassword);
      await conn.query("UPDATE students SET password_hash = ? WHERE id = ?", [
        nextHash,
        result.studentId,
      ]);

      await conn.query(
        "UPDATE student_password_resets SET used_at = NOW() WHERE student_id = ? AND used_at IS NULL",
        [result.studentId]
      );

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    return NextResponse.json({
      success: true,
      message: "Password reset successful! Please sign in with your new password.",
    });
  } catch (error: unknown) {
    console.error("POST /api/student/reset-password error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to reset password. Please try again." },
      { status: 500 }
    );
  }
}
