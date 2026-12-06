import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { getPool, hashPassword, initDb } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import {
  canManageUsers,
  normalizeAdminRole,
  normalizeDataScope,
  resolveEffectivePermissions,
} from "@/lib/adminRbac";

const ALLOWED_ROLES = new Set(["admin", "super_admin", "teacher"]);

interface AdminUserRow extends mysql.RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: string;
  data_scope?: string | null;
  is_active?: number | boolean | null;
  permissions_json?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }
    if (!canManageUsers(admin.role)) {
      return forbiddenResponse("Only Super Admin can view console users.");
    }

    await initDb();
    const pool = await getPool();

    const [adminRows] = await pool.query<AdminUserRow[]>(
      `SELECT id, name, email, role, data_scope, is_active, permissions_json, created_at, updated_at
       FROM admin_users
       ORDER BY id ASC`
    );

    const users = adminRows.map((a) => {
      const role = normalizeAdminRole(a.role);
      const isActive =
        a.is_active === undefined || a.is_active === null ? true : Boolean(a.is_active);
      return {
        id: Number(a.id),
        name: String(a.name),
        email: String(a.email),
        role,
        dataScope: normalizeDataScope(a.data_scope, role),
        isActive,
        permissions: resolveEffectivePermissions(role, a.permissions_json),
        isSelf: Number(a.id) === admin.id,
        createdAt: a.created_at ? new Date(a.created_at).toISOString() : new Date().toISOString(),
        updatedAt: a.updated_at ? new Date(a.updated_at).toISOString() : new Date().toISOString(),
      };
    });

    return NextResponse.json(
      { success: true, users },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/admin/users error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch admin users." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }
    if (!canManageUsers(admin.role)) {
      return forbiddenResponse("Only Super Admin can create console users.");
    }

    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const rawRole =
      typeof body?.role === "string" && body.role.trim()
        ? body.role.trim().toLowerCase()
        : "admin";

    if (!ALLOWED_ROLES.has(rawRole)) {
      return NextResponse.json(
        { success: false, error: "Role must be Admin, Super Admin, or Teacher." },
        { status: 400 }
      );
    }
    const role = normalizeAdminRole(rawRole);
    const dataScope = normalizeDataScope(body?.dataScope, role);
    const isActive = typeof body?.isActive === "boolean" ? body.isActive : true;
    const effectivePerms = resolveEffectivePermissions(role, body?.permissions);
    const permissionsJson = role === "super_admin" ? null : JSON.stringify(effectivePerms);

    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (!password || password.length < 6) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    await initDb();
    const pool = await getPool();

    const [dup] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id FROM admin_users WHERE LOWER(email) = ? LIMIT 1",
      [email]
    );
    if (dup.length > 0) {
      return NextResponse.json(
        { success: false, error: "A user with this email already exists." },
        { status: 409 }
      );
    }

    const [res] = await pool.query<mysql.ResultSetHeader>(
      `INSERT INTO admin_users (name, email, role, data_scope, is_active, permissions_json, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, email, role, dataScope, isActive ? 1 : 0, permissionsJson, hashPassword(password)]
    );

    await recordAdminAuditLog(
      admin,
      "CREATE_USER",
      "admin_user",
      res.insertId,
      `Created ${role} "${name}" (${email}) • scope=${dataScope} • active=${isActive}`
    );

    return NextResponse.json(
      {
        success: true,
        message: `User "${name}" created successfully.`,
        id: res.insertId,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("POST /api/admin/users error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create user." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }
    if (!canManageUsers(admin.role)) {
      return forbiddenResponse("Only Super Admin can update console users.");
    }

    const body = await request.json();
    const id = Number(body?.id);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const rawRole =
      typeof body?.role === "string" && body.role.trim()
        ? body.role.trim().toLowerCase()
        : "admin";
    const newPassword = typeof body?.password === "string" ? body.password : "";

    if (!ALLOWED_ROLES.has(rawRole)) {
      return NextResponse.json(
        { success: false, error: "Role must be Admin, Super Admin, or Teacher." },
        { status: 400 }
      );
    }
    const role = normalizeAdminRole(rawRole);
    const dataScope = normalizeDataScope(body?.dataScope, role);
    const isActive = typeof body?.isActive === "boolean" ? body.isActive : true;
    const effectivePerms = resolveEffectivePermissions(role, body?.permissions);
    const permissionsJson = role === "super_admin" ? null : JSON.stringify(effectivePerms);

    if (id === admin.id && role !== "super_admin") {
      return NextResponse.json(
        { success: false, error: "You cannot downgrade your own Super Admin role." },
        { status: 400 }
      );
    }
    if (id === admin.id && !isActive) {
      return NextResponse.json(
        { success: false, error: "You cannot suspend your own signed-in account." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid user ID is required." },
        { status: 400 }
      );
    }
    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (newPassword && newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    await initDb();
    const pool = await getPool();

    const [dup] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id FROM admin_users WHERE LOWER(email) = ? AND id != ? LIMIT 1",
      [email, id]
    );
    if (dup.length > 0) {
      return NextResponse.json(
        { success: false, error: "Another user already uses this email address." },
        { status: 409 }
      );
    }

    if (newPassword) {
      await pool.query(
        `UPDATE admin_users
         SET name = ?, email = ?, role = ?, data_scope = ?, is_active = ?, permissions_json = ?, password_hash = ?
         WHERE id = ?`,
        [name, email, role, dataScope, isActive ? 1 : 0, permissionsJson, hashPassword(newPassword), id]
      );
    } else {
      await pool.query(
        `UPDATE admin_users
         SET name = ?, email = ?, role = ?, data_scope = ?, is_active = ?, permissions_json = ?
         WHERE id = ?`,
        [name, email, role, dataScope, isActive ? 1 : 0, permissionsJson, id]
      );
    }

    await recordAdminAuditLog(
      admin,
      "UPDATE_USER",
      "admin_user",
      id,
      `Updated "${name}" (${email}) • role=${role} • scope=${dataScope} • active=${isActive}${newPassword ? " • password reset" : ""}`
    );

    return NextResponse.json({
      success: true,
      message: `Updated user "${name}".`,
    });
  } catch (error: unknown) {
    console.error("PATCH /api/admin/users error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update user." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }
    if (!canManageUsers(admin.role)) {
      return forbiddenResponse("Only Super Admin can delete console users.");
    }

    const id = Number(request.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid user ID is required." },
        { status: 400 }
      );
    }

    if (id === admin.id) {
      return NextResponse.json(
        { success: false, error: "You cannot delete the currently signed-in account." },
        { status: 400 }
      );
    }

    await initDb();
    const pool = await getPool();

    const [countRows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM admin_users"
    );
    if (Number(countRows[0]?.cnt || 0) <= 1) {
      return NextResponse.json(
        { success: false, error: "Cannot delete the last remaining admin user." },
        { status: 400 }
      );
    }

    const [targetRows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT name, email, role FROM admin_users WHERE id = ? LIMIT 1",
      [id]
    );

    const [res] = await pool.query<mysql.ResultSetHeader>(
      "DELETE FROM admin_users WHERE id = ?",
      [id]
    );
    if (res.affectedRows === 0) {
      return NextResponse.json({ success: false, error: "User not found." }, { status: 404 });
    }

    if (targetRows[0]) {
      await recordAdminAuditLog(
        admin,
        "DELETE_USER",
        "admin_user",
        id,
        `Deleted ${String(targetRows[0].role)} "${String(targetRows[0].name)}" (${String(targetRows[0].email)})`
      );
    }

    return NextResponse.json({ success: true, message: "User deleted." });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/users error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete user." },
      { status: 500 }
    );
  }
}
