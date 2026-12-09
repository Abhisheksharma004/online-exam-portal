import { NextResponse, connection } from "next/server";
import mysql from "mysql2/promise";
import { ensureExamCategoriesTable, ensureMockTestsTables, getPool } from "@/lib/db";

interface PublicCategoryRow extends mysql.RowDataPacket {
  id: number;
  name: string;
  code: string;
  target_exams: string;
  display_count: string;
}

interface MockTestCountRow extends mysql.RowDataPacket {
  cat_code: string;
  test_count: number;
}

export async function GET() {
  await connection();
  try {
    await ensureExamCategoriesTable();
    await ensureMockTestsTables();
    const pool = await getPool();

    const [rows] = await pool.query<PublicCategoryRow[]>(
      `SELECT id, name, code, target_exams, display_count
       FROM exam_categories
       WHERE is_active = 1
       ORDER BY id ASC`
    );

    const [countRows] = await pool.query<MockTestCountRow[]>(
      `SELECT LOWER(category_code) AS cat_code, COUNT(*) AS test_count
       FROM mock_tests
       GROUP BY LOWER(category_code)`
    );

    const liveCounts = new Map<string, number>();
    for (const c of countRows) {
      liveCounts.set(String(c.cat_code || "").trim().toLowerCase(), Number(c.test_count) || 0);
    }

    const categories = rows.map((row) => {
      const code = String(row.code);
      const liveTestCount = liveCounts.get(code.trim().toLowerCase()) || 0;
      const countLabel = `${liveTestCount} Live Test${liveTestCount === 1 ? "" : "s"}`;

      return {
        dbId: Number(row.id),
        id: code,
        name: String(row.name),
        icon: code.toLowerCase(),
        count: countLabel,
        liveTestCount,
        targetExams: String(row.target_exams || ""),
      };
    });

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
