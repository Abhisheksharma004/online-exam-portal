import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensurePasswordResetsTable, getPool, hashOtp } from "@/lib/db";
import { isEmailDeliveryConfigured, sendPasswordResetOtpEmail } from "@/lib/mailer";

interface StudentLookupRow extends mysql.RowDataPacket {
  id: number;
  name: string;
  email: string;
}

interface RecentOtpRow extends mysql.RowDataPacket {
  elapsed_sec: number;
}

const RESEND_COOLDOWN_SECONDS = 45;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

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

    await ensurePasswordResetsTable();
    const pool = await getPool();

    const [students] = await pool.query<StudentLookupRow[]>(
      "SELECT id, name, email FROM students WHERE LOWER(email) = ? LIMIT 1",
      [rawEmail]
    );

    if (!students || students.length === 0) {
      return NextResponse.json(
        { success: false, error: "No student account found with this email address." },
        { status: 404 }
      );
    }

    const student = students[0];

    // Enforce short cooldown between consecutive OTP sends
    const [recentRows] = await pool.query<RecentOtpRow[]>(
      `SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS elapsed_sec
       FROM student_password_resets
       WHERE student_id = ? AND used_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      [student.id]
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

    // Invalidate any previous unused OTPs for this student
    await pool.query(
      "UPDATE student_password_resets SET used_at = NOW() WHERE student_id = ? AND used_at IS NULL",
      [student.id]
    );

    // Generate cryptographically random 7-digit numeric OTP (zero-padded 0000000 - 9999999)
    const otp = crypto.randomInt(0, 10000000).toString().padStart(7, "0");
    const otpHash = hashOtp(student.email, otp);

    await pool.query(
      `INSERT INTO student_password_resets (student_id, email, otp_hash, expires_at)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))`,
      [student.id, student.email, otpHash]
    );

    const delivery = await sendPasswordResetOtpEmail(student.email, student.name, otp);

    return NextResponse.json({
      success: true,
      message: delivery.delivered
        ? `A 7-digit verification OTP has been sent to ${student.email}.`
        : `7-digit OTP generated for ${student.email} (SMTP/Resend not configured locally).`,
      deliveryMode: delivery.mode,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      ...(process.env.NODE_ENV !== "production" && delivery.mode === "preview"
        ? { previewOtp: otp }
        : {}),
    });
  } catch (error: unknown) {
    console.error("POST /api/student/forgot-password error:", error);
    return NextResponse.json(
      { success: false, error: "Could not send password reset OTP. Please try again." },
      { status: 500 }
    );
  }
}
