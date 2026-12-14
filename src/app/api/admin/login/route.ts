import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPool, initDb, verifyPassword } from "@/lib/db";
import {
  normalizeAdminRole,
  normalizeDataScope,
  resolveEffectivePermissions,
} from "@/lib/adminRbac";
import { createAdminSessionToken, isHttpsRequest } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import mysql from "mysql2/promise";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, remember } = body;
    const rememberSession = remember === true;

    if (!email || typeof email !== "string" || !email.trim()) {
      return NextResponse.json(
        { success: false, error: "Please enter your admin email address." },
        { status: 400 }
      );
    }

    if (!password || typeof password !== "string") {
      return NextResponse.json(
        { success: false, error: "Please enter your admin password." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();

    try {
      await initDb();
    } catch (dbInitErr) {
      console.error("Database initialization error:", dbInitErr);
      return NextResponse.json(
        {
          success: false,
          error: "Database connection failed. Please try again shortly.",
        },
        { status: 500 }
      );
    }

    const pool = await getPool();
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT id, email, password_hash, name, role, data_scope, is_active, permissions_json
       FROM admin_users
       WHERE LOWER(email) = ?
       LIMIT 1`,
      [cleanEmail]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Invalid admin email or password." },
        { status: 401 }
      );
    }

    const user = rows[0];

    const isPasswordValid = verifyPassword(password, user.password_hash);
    if (!isPasswordValid) {
      return NextResponse.json(
        { success: false, error: "Invalid admin email or password." },
        { status: 401 }
      );
    }

    const isActive =
      user.is_active === undefined || user.is_active === null ? true : Boolean(user.is_active);
    if (!isActive) {
      return NextResponse.json(
        {
          success: false,
          error: "Your console account has been suspended. Contact a Super Admin.",
        },
        { status: 403 }
      );
    }

    const normalizedRole = normalizeAdminRole(user.role);
    const effectiveScope = normalizeDataScope(user.data_scope, normalizedRole);
    const permissions = resolveEffectivePermissions(normalizedRole, user.permissions_json);

    const ttlMs = rememberSession ? 1000 * 60 * 60 * 24 * 7 : 1000 * 60 * 60 * 24;
    const sessionToken = createAdminSessionToken(
      {
        userId: Number(user.id),
        email: String(user.email),
        role: normalizedRole,
      },
      ttlMs
    );

    const cookieStore = await cookies();
    cookieStore.set("yet_admin_session", sessionToken, {
      httpOnly: true,
      secure: isHttpsRequest(request),
      sameSite: "lax",
      path: "/",
      ...(rememberSession ? { maxAge: 60 * 60 * 24 * 7 } : {}),
    });

    await recordAdminAuditLog(
      {
        id: Number(user.id),
        name: String(user.name),
        email: String(user.email),
        role: normalizedRole,
      },
      "LOGIN",
      "auth",
      user.id,
      `Signed in (${rememberSession ? "remembered 7d" : "session"})`
    );

    return NextResponse.json({
      success: true,
      message: "Admin authenticated successfully.",
      user: {
        id: Number(user.id),
        email: String(user.email),
        name: String(user.name),
        role: normalizedRole,
        dataScope: effectiveScope,
        isActive,
        permissions,
      },
    });
  } catch (error: unknown) {
    console.error("Admin login API error:", error);
    const errorMessage = error instanceof Error ? error.message : "Internal Server Error";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
