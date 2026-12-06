import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { getPool, hashPassword, verifyPassword } from "@/lib/db";
import { verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";

export async function POST(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";

    if (!currentPassword) {
      return NextResponse.json(
        { success: false, error: "Current password is required." },
        { status: 400 }
      );
    }
    if (!newPassword || newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }
    if (currentPassword === newPassword) {
      return NextResponse.json(
        { success: false, error: "New password must be different from current password." },
        { status: 400 }
      );
    }

    const pool = await getPool();
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT password_hash FROM admin_users WHERE id = ? LIMIT 1",
      [admin.id]
    );
    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "User account not found." },
        { status: 404 }
      );
    }

    const valid = verifyPassword(currentPassword, String(rows[0].password_hash || ""));
    if (!valid) {
      return NextResponse.json(
        { success: false, error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    await pool.query("UPDATE admin_users SET password_hash = ? WHERE id = ?", [
      hashPassword(newPassword),
      admin.id,
    ]);

    await recordAdminAuditLog(
      admin,
      "CHANGE_PASSWORD",
      "auth",
      admin.id,
      "Changed own console password"
    );

    return NextResponse.json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (error: unknown) {
    console.error("POST /api/admin/change-password error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update password." },
      { status: 500 }
    );
  }
}
