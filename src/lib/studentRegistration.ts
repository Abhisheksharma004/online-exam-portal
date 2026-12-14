import crypto from "node:crypto";
import mysql from "mysql2/promise";
import { NextResponse } from "next/server";
import {
  ensureStudentRegistrationOtpsTable,
  getPool,
  hashOtp,
  initDb,
  verifyOtp,
} from "@/lib/db";
import { isEmailDeliveryConfigured, sendRegistrationOtpEmail } from "@/lib/mailer";

export interface ValidatedRegistrationFields {
  name: string;
  email: string;
  phone: string;
  targetExam: string;
  password: string;
}

interface RecentOtpRow extends mysql.RowDataPacket {
  elapsed_sec: number;
}

interface RegistrationOtpRow extends mysql.RowDataPacket {
  id: number;
  otp_hash: string;
  attempts: number;
  is_expired: number;
}

const MAX_OTP_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 45;

function regOtpScopeKey(email: string): string {
  return `register:${email.trim().toLowerCase()}`;
}

/** Validates basic student registration inputs before OTP issuance or account creation. */
export function validateRegistrationFields(
  body: Record<string, unknown>
):
  | { ok: true; data: ValidatedRegistrationFields }
  | { ok: false; response: NextResponse } {
  const { name, email, phone, targetExam, password } = body;

  if (!name || typeof name !== "string" || name.trim().length < 2) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Please enter a valid full name (minimum 2 characters)." },
        { status: 400 }
      ),
    };
  }

  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 }
      ),
    };
  }

  const cleanPhone = typeof phone === "string" ? phone.trim() : "";
  if (cleanPhone.replace(/\D/g, "").length < 10) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      ),
    };
  }

  if (!password || typeof password !== "string" || password.length < 6) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Password must be at least 6 characters long." },
        { status: 400 }
      ),
    };
  }

  const cleanTargetExam =
    (typeof targetExam === "string" && targetExam.trim()) || "SSC CGL";

  return {
    ok: true,
    data: {
      name: name.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      targetExam: cleanTargetExam,
      password,
    },
  };
}

/** Sends a 7-digit email verification OTP for a new student registration. */
export async function sendStudentRegistrationOtp(
  fields: ValidatedRegistrationFields
): Promise<NextResponse> {
  if (process.env.NODE_ENV === "production" && !isEmailDeliveryConfigured()) {
    return NextResponse.json(
      {
        success: false,
        error: "Email OTP service is not configured yet. Please contact portal support.",
      },
      { status: 503 }
    );
  }

  await ensureStudentRegistrationOtpsTable();
  const pool = await getPool();

  const [existingRows] = await pool.query<mysql.RowDataPacket[]>(
    "SELECT id FROM students WHERE LOWER(email) = ? LIMIT 1",
    [fields.email]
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

  const [recentRows] = await pool.query<RecentOtpRow[]>(
    `SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS elapsed_sec
     FROM student_registration_otps
     WHERE LOWER(email) = ? AND used_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [fields.email]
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
    "UPDATE student_registration_otps SET used_at = NOW() WHERE LOWER(email) = ? AND used_at IS NULL",
    [fields.email]
  );

  const otp = crypto.randomInt(0, 10000000).toString().padStart(7, "0");
  const otpHash = hashOtp(regOtpScopeKey(fields.email), otp);

  await pool.query(
    `INSERT INTO student_registration_otps (email, otp_hash, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))`,
    [fields.email, otpHash]
  );

  const delivery = await sendRegistrationOtpEmail(fields.email, fields.name, otp);

  return NextResponse.json({
    success: true,
    message: delivery.delivered
      ? `A 7-digit verification OTP has been sent to ${fields.email}.`
      : `7-digit OTP generated for ${fields.email} (SMTP/Resend not configured locally).`,
    deliveryMode: delivery.mode,
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    ...(process.env.NODE_ENV !== "production" && delivery.mode === "preview"
      ? { previewOtp: otp }
      : {}),
  });
}

/** Validates the active 7-digit email OTP before creating the student account. */
export async function verifyStudentRegistrationOtp(
  email: string,
  rawOtp: unknown
): Promise<{ ok: true; otpId: number } | { ok: false; status: number; error: string }> {
  const otp = typeof rawOtp === "string" ? rawOtp.trim() : "";
  if (!/^\d{7}$/.test(otp)) {
    return {
      ok: false,
      status: 400,
      error: "Please enter the valid 7-digit verification OTP sent to your email.",
    };
  }

  await initDb();
  await ensureStudentRegistrationOtpsTable();
  const pool = await getPool();

  const [rows] = await pool.query<RegistrationOtpRow[]>(
    `SELECT id, otp_hash, attempts, (expires_at < NOW()) AS is_expired
     FROM student_registration_otps
     WHERE LOWER(email) = ? AND used_at IS NULL
     ORDER BY id DESC
     LIMIT 1`,
    [email]
  );

  if (!rows || rows.length === 0) {
    return {
      ok: false,
      status: 400,
      error: "No active email OTP found. Please request a new 7-digit verification OTP.",
    };
  }

  const row = rows[0];

  if (Number(row.attempts) >= MAX_OTP_ATTEMPTS) {
    await pool.query("UPDATE student_registration_otps SET used_at = NOW() WHERE id = ?", [row.id]);
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect OTP attempts. Please request a new 7-digit OTP.",
    };
  }

  if (Number(row.is_expired) === 1) {
    await pool.query("UPDATE student_registration_otps SET used_at = NOW() WHERE id = ?", [row.id]);
    return {
      ok: false,
      status: 400,
      error: "This 7-digit OTP has expired. Please request a new one.",
    };
  }

  if (!verifyOtp(regOtpScopeKey(email), otp, row.otp_hash)) {
    const nextAttempts = Number(row.attempts) + 1;
    await pool.query("UPDATE student_registration_otps SET attempts = ? WHERE id = ?", [
      nextAttempts,
      row.id,
    ]);
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
    if (remaining === 0) {
      await pool.query("UPDATE student_registration_otps SET used_at = NOW() WHERE id = ?", [row.id]);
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

  return { ok: true, otpId: Number(row.id) };
}
