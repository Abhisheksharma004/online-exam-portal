import crypto from "node:crypto";
import mysql from "mysql2/promise";
import { NextResponse } from "next/server";
import {
  ensureAdminPasswordResetsTable,
  ensurePasswordResetsTable,
  getPool,
  hashOtp,
  hashPassword,
  verifyOtp,
} from "@/lib/db";
import { isEmailDeliveryConfigured, sendPasswordResetOtpEmail } from "@/lib/mailer";

export type ResetScope = "student" | "admin";

interface ScopeConfig {
  userTable: "students" | "admin_users";
  resetTable: "student_password_resets" | "admin_password_resets";
  userIdCol: "student_id" | "admin_id";
  portalLabel: string;
  notFoundError: string;
  ensureTable: () => Promise<void>;
}

const SCOPE_CONFIG: Record<ResetScope, ScopeConfig> = {
  student: {
    userTable: "students",
    resetTable: "student_password_resets",
    userIdCol: "student_id",
    portalLabel: "student account",
    notFoundError: "No student account found with this email address.",
    ensureTable: ensurePasswordResetsTable,
  },
  admin: {
    userTable: "admin_users",
    resetTable: "admin_password_resets",
    userIdCol: "admin_id",
    portalLabel: "Admin Console",
    notFoundError: "No admin account found with this email address.",
    ensureTable: ensureAdminPasswordResetsTable,
  },
};

interface UserLookupRow extends mysql.RowDataPacket {
  id: number;
  name: string;
  email: string;
}

interface RecentOtpRow extends mysql.RowDataPacket {
  elapsed_sec: number;
}

interface ResetRow extends mysql.RowDataPacket {
  id: number;
  user_id: number;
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
      userId: number;
      email: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

const MAX_OTP_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 45;

/**
 * Validates the latest unused 7-digit password reset OTP for either a student or admin email
 * and tracks failed verification attempts in MySQL.
 */
export async function validateScopedResetOtp(
  scope: ResetScope,
  rawEmail: unknown,
  rawOtp: unknown
): Promise<OtpValidationResult> {
  const cfg = SCOPE_CONFIG[scope];
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  const otp = typeof rawOtp === "string" ? rawOtp.trim() : "";

  if (!email || !email.includes("@")) {
    return { ok: false, status: 400, error: "Please enter a valid registered email address." };
  }

  if (!/^\d{7}$/.test(otp)) {
    return { ok: false, status: 400, error: "OTP must be exactly 7 numeric digits." };
  }

  await cfg.ensureTable();
  const pool = await getPool();

  const [rows] = await pool.query<ResetRow[]>(
    `SELECT id, ${cfg.userIdCol} AS user_id, email, otp_hash, attempts, (expires_at < NOW()) AS is_expired
     FROM ${cfg.resetTable}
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
    await pool.query(`UPDATE ${cfg.resetTable} SET used_at = NOW() WHERE id = ?`, [row.id]);
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect OTP attempts. Please request a new 7-digit OTP.",
    };
  }

  if (Number(row.is_expired) === 1) {
    await pool.query(`UPDATE ${cfg.resetTable} SET used_at = NOW() WHERE id = ?`, [row.id]);
    return {
      ok: false,
      status: 400,
      error: "This 7-digit OTP has expired. Please request a new one.",
    };
  }

  if (!verifyOtp(email, otp, row.otp_hash)) {
    const nextAttempts = Number(row.attempts) + 1;
    await pool.query(`UPDATE ${cfg.resetTable} SET attempts = ? WHERE id = ?`, [
      nextAttempts,
      row.id,
    ]);
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
    if (remaining === 0) {
      await pool.query(`UPDATE ${cfg.resetTable} SET used_at = NOW() WHERE id = ?`, [row.id]);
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

  const uid = Number(row.user_id);
  return {
    ok: true,
    resetId: Number(row.id),
    studentId: uid,
    userId: uid,
    email,
  };
}

/** Backwards-compatible wrapper for student OTP routes. */
export async function validateActiveResetOtp(
  rawEmail: unknown,
  rawOtp: unknown
): Promise<OtpValidationResult> {
  return validateScopedResetOtp("student", rawEmail, rawOtp);
}

/** Handles sending a 7-digit email OTP for either student or admin password reset. */
export async function handleScopedForgotPassword(scope: ResetScope, rawEmailInput: unknown) {
  const cfg = SCOPE_CONFIG[scope];
  const rawEmail = typeof rawEmailInput === "string" ? rawEmailInput.trim().toLowerCase() : "";

  if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return NextResponse.json(
      { success: false, error: "Please enter a valid registered email address." },
      { status: 400 }
    );
  }

  if (process.env.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return NextResponse.json(
      {
        success: false,
        error: "Email OTP service is not configured yet. Please contact portal support.",
      },
      { status: 503 }
    );
  }

  await cfg.ensureTable();
  const pool = await getPool();

  const [users] = await pool.query<UserLookupRow[]>(
    `SELECT id, name, email FROM ${cfg.userTable} WHERE LOWER(email) = ? LIMIT 1`,
    [rawEmail]
  );

  if (!users || users.length === 0) {
    return NextResponse.json({ success: false, error: cfg.notFoundError }, { status: 404 });
  }

  const user = users[0];

  const [recentRows] = await pool.query<RecentOtpRow[]>(
    `SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS elapsed_sec
     FROM ${cfg.resetTable}
     WHERE ${cfg.userIdCol} = ? AND used_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [user.id]
  );

  if (recentRows && recentRows.length > 0) {
    const elapsedSec = Number(recentRows[0].elapsed_sec);
    if (elapsedSec >= 0 && elapsedSec < RESEND_COOLDOWN_SECONDS) {
      const waitSec = RESEND_COOLDOWN_SECONDS - elapsedSec;
      return NextResponse.json(
        {
          success: false,
          error: `Please wait ${waitSec}s before requesting another 7-digit OTP.`,
          retryAfterSeconds: waitSec,
        },
        { status: 429 }
      );
    }
  }

  await pool.query(
    `UPDATE ${cfg.resetTable} SET used_at = NOW() WHERE ${cfg.userIdCol} = ? AND used_at IS NULL`,
    [user.id]
  );

  const otp = crypto.randomInt(0, 10000000).toString().padStart(7, "0");
  const otpHash = hashOtp(user.email, otp);

  await pool.query(
    `INSERT INTO ${cfg.resetTable} (${cfg.userIdCol}, email, otp_hash, expires_at)
     VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))`,
    [user.id, user.email, otpHash]
  );

  const delivery = await sendPasswordResetOtpEmail(
    user.email,
    user.name,
    otp,
    cfg.portalLabel
  );

  return NextResponse.json({
    success: true,
    message: delivery.delivered
      ? `A 7-digit verification OTP has been sent to ${user.email}.`
      : `7-digit OTP generated for ${user.email} (SMTP/Resend not configured locally).`,
    deliveryMode: delivery.mode,
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    ...(process.env.NODE_ENV !== "production" && delivery.mode === "preview"
      ? { previewOtp: otp }
      : {}),
  });
}

/** Handles verifying the 7-digit OTP and updating password hash atomically for student or admin. */
export async function handleScopedResetPassword(
  scope: ResetScope,
  rawEmail: unknown,
  rawOtp: unknown,
  rawNewPassword: unknown
) {
  const cfg = SCOPE_CONFIG[scope];
  const newPassword = typeof rawNewPassword === "string" ? rawNewPassword : "";

  if (newPassword.length < 6) {
    return NextResponse.json(
      { success: false, error: "New password must be at least 6 characters long." },
      { status: 400 }
    );
  }

  const result = await validateScopedResetOtp(scope, rawEmail, rawOtp);
  if (!result.ok) {
    return NextResponse.json({ success: false, error: result.error }, { status: result.status });
  }

  const pool = await getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const nextHash = hashPassword(newPassword);
    await conn.query(`UPDATE ${cfg.userTable} SET password_hash = ? WHERE id = ?`, [
      nextHash,
      result.userId,
    ]);

    await conn.query(
      `UPDATE ${cfg.resetTable} SET used_at = NOW() WHERE ${cfg.userIdCol} = ? AND used_at IS NULL`,
      [result.userId]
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
}
