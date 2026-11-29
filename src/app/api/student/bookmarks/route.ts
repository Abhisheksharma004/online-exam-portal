import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureBookmarksTable, getPool } from "@/lib/db";
import { verifyStudentSession } from "@/lib/studentAuth";

interface BookmarkJoinRow extends mysql.RowDataPacket {
  bookmark_id: number;
  question_id: number;
  section_name: string;
  question_text: string;
  options_json: string;
  correct_option: number;
  mock_test_id: number;
  mock_test_title: string;
  category_code: string;
  created_at: Date | string;
}

async function fetchBookmarksForStudent(studentId: number) {
  const pool = await getPool();
  const [rows] = await pool.query<BookmarkJoinRow[]>(
    `SELECT b.id AS bookmark_id, b.question_id, b.created_at,
            q.section_name, q.question_text, q.options_json, q.correct_option, q.mock_test_id,
            m.title AS mock_test_title, m.category_code
     FROM student_bookmarks b
     INNER JOIN mock_test_questions q ON b.question_id = q.id
     INNER JOIN mock_tests m ON q.mock_test_id = m.id
     WHERE b.student_id = ?
     ORDER BY b.created_at DESC, b.id DESC`,
    [studentId]
  );

  return rows.map((r) => {
    let options: string[] = [];
    try {
      const parsed = JSON.parse(String(r.options_json || "[]")) as unknown;
      if (Array.isArray(parsed)) options = parsed.map((o) => String(o ?? ""));
    } catch {
      options = [];
    }
    return {
      bookmarkId: Number(r.bookmark_id),
      questionId: Number(r.question_id),
      sectionName: String(r.section_name),
      questionText: String(r.question_text),
      options,
      correctOption: Number(r.correct_option) || 0,
      mockTestId: Number(r.mock_test_id),
      mockTestTitle: String(r.mock_test_title),
      categoryCode: String(r.category_code),
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    };
  });
}

export async function GET(request: NextRequest) {
  try {
    const student = await verifyStudentSession(request);
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    await ensureBookmarksTable();
    const bookmarks = await fetchBookmarksForStudent(student.id);

    return NextResponse.json(
      {
        success: true,
        bookmarks,
        bookmarkedQuestionIds: bookmarks.map((b) => b.questionId),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/student/bookmarks error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load bookmarks." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const student = await verifyStudentSession(request);
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const questionId = Number(body.questionId);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid questionId is required." },
        { status: 400 }
      );
    }

    await ensureBookmarksTable();
    const pool = await getPool();

    const [existing] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id FROM student_bookmarks WHERE student_id = ? AND question_id = ? LIMIT 1",
      [student.id, questionId]
    );

    let bookmarked = false;
    if (existing.length > 0) {
      await pool.query("DELETE FROM student_bookmarks WHERE id = ?", [existing[0].id]);
      bookmarked = false;
    } else {
      await pool.query(
        "INSERT INTO student_bookmarks (student_id, question_id) VALUES (?, ?)",
        [student.id, questionId]
      );
      bookmarked = true;
    }

    const bookmarks = await fetchBookmarksForStudent(student.id);
    return NextResponse.json({
      success: true,
      bookmarked,
      bookmarks,
      bookmarkedQuestionIds: bookmarks.map((b) => b.questionId),
    });
  } catch (error: unknown) {
    console.error("POST /api/student/bookmarks error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to toggle bookmark." },
      { status: 500 }
    );
  }
}
