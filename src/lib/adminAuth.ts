import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPool, initDb } from "@/lib/db";
import mysql from "mysql2/promise";
import {
  AdminDataScope,
  AdminEffectivePermissions,
  AdminRole,
  normalizeAdminRole,
  normalizeDataScope,
  resolveEffectivePermissions,
} from "@/lib/adminRbac";

export interface AuthenticatedAdmin {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  dataScope: AdminDataScope;
  isActive: boolean;
  permissions: AdminEffectivePermissions;
}

interface AdminSessionPayload {
  userId: number;
  email: string;
  role: AdminRole;
  iat: number;
  exp: number;
}

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  process.env.OTP_SECRET ||
  process.env.MYSQL_PASSWORD ||
  "yet_admin_hmac_session_secret_key";

const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encodedPayload)
    .digest("base64url");
}

export function createAdminSessionToken(
  payload: { userId: number; email: string; role: AdminRole },
  ttlMs: number = DEFAULT_SESSION_TTL_MS
): string {
  const now = Date.now();
  const fullPayload: AdminSessionPayload = {
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
    iat: now,
    exp: now + ttlMs,
  };
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifyAdminSessionToken(token: string): AdminSessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = signPayload(encodedPayload);
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = Buffer.from(encodedPayload, "base64url").toString("utf-8");
    const parsed = JSON.parse(decoded) as Partial<AdminSessionPayload>;
    if (
      typeof parsed.userId !== "number" ||
      !Number.isInteger(parsed.userId) ||
      parsed.userId <= 0 ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed as AdminSessionPayload;
  } catch {
    return null;
  }
}

/**
 * Verifies the HMAC-signed yet_admin_session cookie against the admin_users MySQL table.
 * Rejects invalid/expired signatures and suspended accounts immediately.
 */
export async function verifyAdminSession(
  request: NextRequest
): Promise<AuthenticatedAdmin | null> {
  const sessionCookie = request.cookies.get("yet_admin_session");
  if (!sessionCookie || !sessionCookie.value) {
    return null;
  }

  const tokenData = verifyAdminSessionToken(sessionCookie.value);
  if (!tokenData) {
    return null;
  }

  await initDb();
  const pool = await getPool();
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT id, email, name, role, data_scope, is_active, permissions_json
     FROM admin_users
     WHERE id = ?
     LIMIT 1`,
    [tokenData.userId]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const user = rows[0];
  const isActive = user.is_active === undefined || user.is_active === null ? true : Boolean(user.is_active);
  if (!isActive) {
    return null;
  }

  const role = normalizeAdminRole(user.role);
  const dataScope = normalizeDataScope(user.data_scope, role);
  const permissions = resolveEffectivePermissions(role, user.permissions_json);

  return {
    id: Number(user.id),
    email: String(user.email),
    name: String(user.name),
    role,
    dataScope,
    isActive,
    permissions,
  };
}

export function isHttpsRequest(request: NextRequest): boolean {
  return (
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https"
  );
}

export function forbiddenResponse(
  message = "You do not have permission to perform this action."
) {
  return NextResponse.json({ success: false, error: message }, { status: 403 });
}
