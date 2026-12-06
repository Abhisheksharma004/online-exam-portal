import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureQuestionsTable, getPool } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import { canDeleteQuestions, isFullDataAccess } from "@/lib/adminRbac";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }
    if (!canDeleteQuestions(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have permission to delete questions.");
    }

    const { id } = await context.params;
    const questionId = Number(id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid question ID." },
        { status: 400 }
      );
    }

    await ensureQuestionsTable();
    const pool = await getPool();

    const [foundRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT q.id, q.created_by, m.created_by AS mock_test_created_by
       FROM mock_test_questions q
       LEFT JOIN mock_tests m ON q.mock_test_id = m.id
       WHERE q.id = ? LIMIT 1`,
      [questionId]
    );
    if (foundRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Question not found." },
        { status: 404 }
      );
    }
    const row = foundRows[0];
    if (
      !isFullDataAccess(admin) &&
      Number(row.created_by) !== admin.id &&
      Number(row.mock_test_created_by) !== admin.id
    ) {
      return forbiddenResponse("You can only delete questions you created.");
    }

    const [result] = await pool.query<mysql.ResultSetHeader>(
      "DELETE FROM mock_test_questions WHERE id = ?",
      [questionId]
    );
    if (result.affectedRows === 0) {
      return NextResponse.json(
        { success: false, error: "Question not found." },
        { status: 404 }
      );
    }

    await recordAdminAuditLog(
      admin,
      "DELETE_QUESTION",
      "question",
      questionId,
      `Deleted question #Q-${questionId}`
    );

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/questions/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete question from database." },
      { status: 500 }
    );
  }
}
