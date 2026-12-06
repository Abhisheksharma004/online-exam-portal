import { ensureAuditLogsTable, getPool } from "@/lib/db";

export interface AuditActor {
  id: number;
  name: string;
  email: string;
  role: string;
}

/**
 * Records an admin activity event in MySQL (best-effort; never breaks primary mutations).
 */
export async function recordAdminAuditLog(
  actor: AuditActor,
  action: string,
  entityType: string,
  entityId?: number | string | null,
  details?: string | null
): Promise<void> {
  try {
    await ensureAuditLogsTable();
    const pool = await getPool();
    await pool.query(
      `INSERT INTO admin_audit_logs
        (admin_id, admin_name, admin_email, admin_role, action, entity_type, entity_id, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        actor.id || null,
        String(actor.name || "").slice(0, 120),
        String(actor.email || "").slice(0, 191),
        String(actor.role || "").slice(0, 50),
        action.slice(0, 60),
        entityType.slice(0, 60),
        entityId !== undefined && entityId !== null ? String(entityId).slice(0, 60) : null,
        details ? details.slice(0, 1000) : null,
      ]
    );
  } catch (err) {
    console.warn("Admin audit log insert notice:", err);
  }
}
