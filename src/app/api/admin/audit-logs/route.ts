import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import mysql from "mysql2/promise";
import { ensureAuditLogsTable, getPool } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { canManageUsers } from "@/lib/adminRbac";

interface AuditLogRow extends mysql.RowDataPacket {
  id: number;
  admin_id: number | null;
  admin_name: string;
  admin_email: string;
  admin_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: string | null;
  created_at: Date | string;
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
      return forbiddenResponse("Only Super Admin can inspect activity audit logs.");
    }

    await ensureAuditLogsTable();
    const pool = await getPool();
    const [rows] = await pool.query<AuditLogRow[]>(
      `SELECT id, admin_id, admin_name, admin_email, admin_role, action, entity_type, entity_id, details, created_at
       FROM admin_audit_logs
       ORDER BY created_at DESC, id DESC
       LIMIT 200`
    );

    const logs = rows.map((r) => ({
      id: Number(r.id),
      adminId: r.admin_id !== null ? Number(r.admin_id) : null,
      adminName: String(r.admin_name || ""),
      adminEmail: String(r.admin_email || ""),
      adminRole: String(r.admin_role || ""),
      action: String(r.action || ""),
      entityType: String(r.entity_type || ""),
      entityId: r.entity_id !== null ? String(r.entity_id) : null,
      details: r.details !== null ? String(r.details) : "",
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    }));

    return NextResponse.json(
      { success: true, logs },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    unstable_rethrow(error);
    console.error("GET /api/admin/audit-logs error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load audit logs." },
      { status: 500 }
    );
  }
}
