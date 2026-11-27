import { NextRequest } from "next/server";
import { getPool } from "@/lib/db";
import mysql from "mysql2/promise";

export interface AuthenticatedAdmin {
  id: number;
  email: string;
  name: string;
  role: string;
}

/**
 * Verifies the yet_admin_session cookie against the admin_users MySQL table.
 * Returns the authenticated admin user or null if invalid/unauthenticated.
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

  const pool = await getPool();
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    "SELECT id, email, name, role FROM admin_users WHERE id = ? LIMIT 1",
    [tokenData.userId]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const user = rows[0];
  return {
    id: Number(user.id),
    email: String(user.email),
    name: String(user.name),
    role: String(user.role),
  };
}
