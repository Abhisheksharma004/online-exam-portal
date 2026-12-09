import { NextResponse, connection } from "next/server";
import mysql from "mysql2/promise";
import { ensureMockTestsTables, ensureQuestionsTable, getPool } from "@/lib/db";
import { fetchAllMockTestsFromDb } from "@/lib/mockTestHelpers";

interface CountRow extends mysql.RowDataPacket {
  cnt: number;
}

export async function GET() {
  await connection();
  try {
    await ensureMockTestsTables();
    await ensureQuestionsTable();
    const pool = await getPool();

    const [tests, [catCountRows], [questionCountRows], [studentCountRows]] = await Promise.all([
      fetchAllMockTestsFromDb(),
      pool.query<CountRow[]>("SELECT COUNT(*) AS cnt FROM exam_categories WHERE is_active = 1"),
      pool.query<CountRow[]>("SELECT COUNT(*) AS cnt FROM mock_test_questions"),
      pool.query<CountRow[]>("SELECT COUNT(*) AS cnt FROM students"),
    ]);

    return NextResponse.json(
      {
        success: true,
        tests,
        stats: {
          categoriesCount: Number(catCountRows[0]?.cnt) || 0,
          testsCount: tests.length,
          questionsCount: Number(questionCountRows[0]?.cnt) || 0,
          studentsCount: Number(studentCountRows[0]?.cnt) || 0,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/mock-tests error:", error);
    return NextResponse.json(
      { success: false, tests: [], error: "Failed to fetch mock tests." },
      { status: 500 }
    );
  }
}
