import { NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureExamCategoriesTable, getPool } from "@/lib/db";

interface PublicCategoryRow extends mysql.RowDataPacket {
  id: number;
  name: string;
  code: string;
  target_exams: string;
  display_count: string;
}

export async function GET() {
  try {
    await ensureExamCategoriesTable();
    const pool = await getPool();

    const [rows] = await pool.query<PublicCategoryRow[]>(
      `SELECT id, name, code, target_exams, display_count
       FROM exam_categories
       WHERE is_active = 1
       ORDER BY id ASC`
    );

    const categories = rows.map((row) => ({
      dbId: Number(row.id),
      id: String(row.code),
      name: String(row.name),
      icon: String(row.code).toLowerCase(),
      count: String(row.display_count || "0+ Tests"),
      targetExams: String(row.target_exams || ""),
    }));

    return NextResponse.json(
      { success: true, categories },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/exam-categories error:", error);
    return NextResponse.json(
      { success: false, categories: [], error: "Failed to load exam categories." },
      { status: 500 }
    );
  }
}
