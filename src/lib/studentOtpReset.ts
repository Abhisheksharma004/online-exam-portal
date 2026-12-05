import mysql from "mysql2/promise";
import { ensurePasswordResetsTable, getPool, verifyOtp } from "@/lib/db";

interface ResetRow extends mysql.RowDataPacket {
  id: number;
  student_id: number;
  email: string;
  otp_hash: string;
  is_expired: number;
  attempts: number;
}

export type OtpValidationResult =
  | {
      ok: true;
      resetId: number;
      studentId: number;
      email: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

const MAX_OTP_ATTEMPTS = 5;

/**
 * Validates the latest unused 7-digit password reset OTP for a student email
 * and tracks failed verification attempts in MySQL.
 */
export async function validateActiveResetOtp(
  rawEmail: unknown,
  rawOtp: unknown
): Promise<OtpValidationResult> {
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  const otp = typeof rawOtp === "string" ? rawOtp.trim() : "";

  if (!email || !email.includes("@")) {
    return { ok: false, status: 400, error: "Please enter a valid registered email address." };
  }

  if (!/^\d{7}$/.test(otp)) {
    return { ok: false, status: 400, error: "OTP must be exactly 7 numeric digits." };
  }

  await ensurePasswordResetsTable();
  const pool = await getPool();

  const [rows] = await pool.query<ResetRow[]>(
    `SELECT id, student_id, email, otp_hash, attempts, (expires_at < NOW()) AS is_expired
     FROM student_password_resets
     WHERE LOWER(email) = ? AND used_at IS NULL
     ORDER BY id DESC
     LIMIT 1`,
    [email]
  );

  if (!rows || rows.length === 0) {
    return {
      ok: false,
      status: 400,
      error: "No active OTP request found. Please request a new 7-digit OTP.",
    };
  }

  const row = rows[0];

  if (Number(row.attempts) >= MAX_OTP_ATTEMPTS) {
    await pool.query("UPDATE student_password_resets SET used_at = NOW() WHERE id = ?", [row.id]);
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect OTP attempts. Please request a new 7-digit OTP.",
    };
  }

  if (Number(row.is_expired) === 1) {
    await pool.query("UPDATE student_password_resets SET used_at = NOW() WHERE id = ?", [row.id]);
    return {
      ok: false,
      status: 400,
      error: "This 7-digit OTP has expired. Please request a new one.",
    };
  }

  if (!verifyOtp(email, otp, row.otp_hash)) {
    const nextAttempts = Number(row.attempts) + 1;
    await pool.query("UPDATE student_password_resets SET attempts = ? WHERE id = ?", [
      nextAttempts,
      row.id,
    ]);
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
    if (remaining === 0) {
      await pool.query("UPDATE student_password_resets SET used_at = NOW() WHERE id = ?", [row.id]);
      return {
        ok: false,
        status: 429,
        error: "Too many incorrect OTP attempts. Please request a new 7-digit OTP.",
      };
    }
    return {
      ok: false,
      status: 400,
      error: `Invalid 7-digit OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
    };
  }

  return {
    ok: true,
    resetId: Number(row.id),
    studentId: Number(row.student_id),
    email,
  };
}
