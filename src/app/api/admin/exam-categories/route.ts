import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureExamCategoriesTable, getPool } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import { canManageCategories } from "@/lib/adminRbac";
import {
  CategoryDbRow,
  getStudentCountsByTarget,
  serializeCategoryRow,
} from "@/lib/examCategoryHelpers";

export async function GET(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }

    await ensureExamCategoriesTable();
    const pool = await getPool();

    const [rows] = await pool.query<CategoryDbRow[]>(
      "SELECT id, name, code, target_exams, display_count, is_active, created_at, updated_at FROM exam_categories ORDER BY created_at DESC, id DESC"
    );

    const { rows: studentRows, totalStudents } = await getStudentCountsByTarget();
    const categories = rows.map((row) => serializeCategoryRow(row, studentRows));

    return NextResponse.json(
      {
        success: true,
        categories,
        totalStudents,
        syncedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/admin/exam-categories error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch exam categories from database." },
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
    if (!canManageCategories(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have permission to create exam categories.");
    }

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const targetExams = typeof body.targetExams === "string" ? body.targetExams.trim() : "";
    const displayCount = typeof body.displayCount === "string" ? body.displayCount.trim() : "";
    const isActive = typeof body.isActive === "boolean" ? body.isActive : true;

    if (!name || !code) {
      return NextResponse.json(
        { success: false, error: "Category name and short code are required." },
        { status: 400 }
      );
    }

    await ensureExamCategoriesTable();
    const pool = await getPool();

    const [existing] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id FROM exam_categories WHERE LOWER(code) = LOWER(?) LIMIT 1",
      [code]
    );
    if (existing.length > 0) {
      return NextResponse.json(
        { success: false, error: `Category code "${code}" already exists.` },
        { status: 409 }
      );
    }

    const [result] = await pool.query<mysql.ResultSetHeader>(
      `INSERT INTO exam_categories (name, code, target_exams, display_count, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, code, targetExams, displayCount || "0+ Tests", isActive ? 1 : 0, admin.id]
    );

    const [createdRows] = await pool.query<CategoryDbRow[]>(
      "SELECT id, name, code, target_exams, display_count, is_active, created_at, updated_at FROM exam_categories WHERE id = ? LIMIT 1",
      [result.insertId]
    );

    const { rows: studentRows } = await getStudentCountsByTarget();
    const category = createdRows[0]
      ? serializeCategoryRow(createdRows[0], studentRows)
      : null;

    await recordAdminAuditLog(
      admin,
      "CREATE_CATEGORY",
      "exam_category",
      result.insertId,
      `Created category "${name}" (${code})`
    );

    return NextResponse.json(
      {
        success: true,
        message: "Exam category saved to database.",
        category,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("POST /api/admin/exam-categories error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save exam category to database." },
      { status: 500 }
    );
  }
}
