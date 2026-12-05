import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureExamCategoriesTable, getPool } from "@/lib/db";
import { verifyAdminSession } from "@/lib/adminAuth";
import {
  CategoryDbRow,
  getStudentCountsByTarget,
  serializeCategoryRow,
} from "@/lib/examCategoryHelpers";

export async function PATCH(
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
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid category ID." },
        { status: 400 }
      );
    }

    await ensureExamCategoriesTable();
    const pool = await getPool();

    const [existingRows] = await pool.query<CategoryDbRow[]>(
      "SELECT id, name, code, target_exams, display_count, is_active FROM exam_categories WHERE id = ? LIMIT 1",
      [categoryId]
    );
    if (existingRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Exam category not found." },
        { status: 404 }
      );
    }

    const current = existingRows[0];
    const body = await request.json();

    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : current.name;
    const code =
      typeof body.code === "string" && body.code.trim()
        ? body.code.trim()
        : current.code;
    const targetExams =
      typeof body.targetExams === "string"
        ? body.targetExams.trim()
        : current.target_exams;
    const displayCount =
      typeof body.displayCount === "string" && body.displayCount.trim()
        ? body.displayCount.trim()
        : current.display_count;
    const isActive =
      typeof body.isActive === "boolean"
        ? body.isActive
        : Boolean(current.is_active);

    if (code.toLowerCase() !== current.code.toLowerCase()) {
      const [dupRows] = await pool.query<mysql.RowDataPacket[]>(
        "SELECT id FROM exam_categories WHERE LOWER(code) = LOWER(?) AND id != ? LIMIT 1",
        [code, categoryId]
      );
      if (dupRows.length > 0) {
        return NextResponse.json(
          { success: false, error: `Category code "${code}" is already in use.` },
          { status: 409 }
        );
      }
    }

    await pool.query(
      `UPDATE exam_categories
       SET name = ?, code = ?, target_exams = ?, display_count = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name, code, targetExams, displayCount, isActive ? 1 : 0, categoryId]
    );

    const [updatedRows] = await pool.query<CategoryDbRow[]>(
      "SELECT id, name, code, target_exams, display_count, is_active, created_at, updated_at FROM exam_categories WHERE id = ? LIMIT 1",
      [categoryId]
    );

    const { rows: studentRows } = await getStudentCountsByTarget();
    const category = updatedRows[0]
      ? serializeCategoryRow(updatedRows[0], studentRows)
      : null;

    return NextResponse.json({
      success: true,
      message: "Exam category updated in database.",
      category,
    });
  } catch (error: unknown) {
    console.error("PATCH /api/admin/exam-categories/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update exam category." },
      { status: 500 }
    );
  }
}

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
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid category ID." },
        { status: 400 }
      );
    }

    await ensureExamCategoriesTable();
    const pool = await getPool();

    const [result] = await pool.query<mysql.ResultSetHeader>(
      "DELETE FROM exam_categories WHERE id = ?",
      [categoryId]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { success: false, error: "Exam category not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Exam category deleted from database.",
    });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/exam-categories/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete exam category." },
      { status: 500 }
    );
  }
}
