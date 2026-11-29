import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureQuestionsTable, getPool } from "@/lib/db";
import { verifyAdminSession } from "@/lib/adminAuth";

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

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/questions/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete question from database." },
      { status: 500 }
    );
  }
}
