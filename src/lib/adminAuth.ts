import { NextRequest, NextResponse } from "next/server";
import { getPool, initDb } from "@/lib/db";
import mysql from "mysql2/promise";
import {
  AdminDataScope,
  AdminRole,
  normalizeAdminRole,
  normalizeDataScope,
} from "@/lib/adminRbac";

export interface AuthenticatedAdmin {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  dataScope: AdminDataScope;
}

/**
 * Verifies the yet_admin_session cookie against the admin_users MySQL table.
 * Returns the authenticated admin user with normalized role & data scope, or null if invalid.
 */
export async function verifyAdminSession(
  request: NextRequest
): Promise<AuthenticatedAdmin | null> {
  const sessionCookie = request.cookies.get("yet_admin_session");
  if (!sessionCookie || !sessionCookie.value) {
    return null;
  }

  let tokenData: { userId?: number; email?: string };
  try {
    const decoded = Buffer.from(sessionCookie.value, "base64url").toString("utf-8");
    tokenData = JSON.parse(decoded);
  } catch {
    return null;
  }

  if (!tokenData?.userId) {
    return null;
  }

  await initDb();
  const pool = await getPool();
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    "SELECT id, email, name, role, data_scope FROM admin_users WHERE id = ? LIMIT 1",
    [tokenData.userId]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const user = rows[0];
  const role = normalizeAdminRole(user.role);
  const dataScope = normalizeDataScope(user.data_scope, role);

  return {
    id: Number(user.id),
    email: String(user.email),
    name: String(user.name),
    role,
    dataScope,
  };
}

export function forbiddenResponse(
  message = "You do not have permission to perform this action."
) {
  return NextResponse.json({ success: false, error: message }, { status: 403 });
}
