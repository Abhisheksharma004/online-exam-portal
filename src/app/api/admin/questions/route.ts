import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureQuestionsTable, getPool } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import { canDeleteQuestions, isFullDataAccess } from "@/lib/adminRbac";
import {
  computePerQuestionMarks,
  fetchAllQuestionsFromDb,
  parseNegativeMarksValue,
} from "@/lib/questionHelpers";

interface MockTestMetaRow extends mysql.RowDataPacket {
  id: number;
  category_code: string;
  total_questions: number;
  total_marks: number;
  negative_marking: string;
  languages: string;
  created_by?: number | null;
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
    if (!canDeleteQuestions(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have permission to delete questions.");
    }

    await ensureQuestionsTable();
    const scopeAdminId = isFullDataAccess(admin) ? undefined : admin.id;
    const questions = await fetchAllQuestionsFromDb(undefined, scopeAdminId);

    return NextResponse.json(
      {
        success: true,
        questions,
        syncedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/admin/questions error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load questions from database." },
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
    if (!canDeleteQuestions(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have permission to delete questions.");
    }

    const body = await request.json();
    const mockTestId = Number(body.mockTestId);
    if (!Number.isInteger(mockTestId) || mockTestId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid mock test ID is required." },
        { status: 400 }
      );
    }

    const rawItems: unknown[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      return NextResponse.json(
        { success: false, error: "Please provide at least one valid question to save." },
        { status: 400 }
      );
    }

    await ensureQuestionsTable();
    const pool = await getPool();

    const [testRows] = await pool.query<MockTestMetaRow[]>(
      `SELECT id, category_code, total_questions, total_marks, negative_marking, languages, created_by
       FROM mock_tests
       WHERE id = ? LIMIT 1`,
      [mockTestId]
    );
    if (testRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Selected mock test does not exist in database." },
        { status: 404 }
      );
    }

    const testMeta = testRows[0];
    if (!isFullDataAccess(admin) && Number(testMeta.created_by) !== admin.id) {
      return forbiddenResponse("You can only save questions for mock tests you created.");
    }
    const perQuestionMarks = computePerQuestionMarks(
      Number(testMeta.total_marks),
      Number(testMeta.total_questions)
    );
    const perQuestionNegative = parseNegativeMarksValue(testMeta.negative_marking);
    const defaultLangs = String(testMeta.languages || "English,Hindi");

    const sanitizedRows: (string | number)[][] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const entry = rawItems[i];
      if (!entry || typeof entry !== "object") continue;
      const obj = entry as Record<string, unknown>;

      const questionText = String(obj.questionEn ?? obj.questionText ?? "").trim();
      const sectionName = String(obj.sectionName ?? "").trim();
      const slotIndex = Number.isInteger(Number(obj.slotIndex))
        ? Math.max(0, Number(obj.slotIndex))
        : i;

      const rawOptions = Array.isArray(obj.optionsEn) ? obj.optionsEn : [];
      const options = rawOptions.slice(0, 6).map((o) => String(o ?? "").trim());
      if (!questionText || !sectionName || options.length < 4 || options.some((o) => !o)) {
        return NextResponse.json(
          {
            success: false,
            error: `Question "${sectionName || "Section"} Q${slotIndex + 1}" must have non-empty statement and all options filled.`,
          },
          { status: 400 }
        );
      }

      const rawCorrect = Number(obj.correctOption);
      const correctOption =
        Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect < options.length
          ? rawCorrect
          : 0;

      const languages = Array.isArray(obj.languages)
        ? obj.languages
            .map((l) => String(l ?? "").trim())
            .filter(Boolean)
            .join(",") || defaultLangs
        : defaultLangs;

      const explanation = String(obj.explanation ?? "").trim();

      sanitizedRows.push([
        mockTestId,
        String(obj.categoryCode || testMeta.category_code),
        sectionName,
        slotIndex,
        questionText,
        JSON.stringify(options),
        correctOption,
        perQuestionMarks,
        perQuestionNegative,
        languages,
        explanation || "",
        admin.id,
      ]);
    }

    if (sanitizedRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "No complete questions to save." },
        { status: 400 }
      );
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query("DELETE FROM mock_test_questions WHERE mock_test_id = ?", [mockTestId]);
      await conn.query(
        `INSERT INTO mock_test_questions
          (mock_test_id, category_code, section_name, slot_index, question_text, options_json, correct_option, marks, negative_marks, languages, explanation, created_by)
         VALUES ?`,
        [sanitizedRows]
      );

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const savedQuestions = await fetchAllQuestionsFromDb(mockTestId);

    await recordAdminAuditLog(
      admin,
      "SAVE_QUESTIONS",
      "question",
      mockTestId,
      `Saved ${savedQuestions.length} question(s) for test #${mockTestId}`
    );

    return NextResponse.json(
      {
        success: true,
        questions: savedQuestions,
        savedCount: savedQuestions.length,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("POST /api/admin/questions error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save questions into database." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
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

    const mockTestIdParam = request.nextUrl.searchParams.get("mockTestId");
    const mockTestId = Number(mockTestIdParam);
    if (!Number.isInteger(mockTestId) || mockTestId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid mockTestId query parameter is required." },
        { status: 400 }
      );
    }

    await ensureQuestionsTable();
    const pool = await getPool();

    if (!isFullDataAccess(admin)) {
      const [testRows] = await pool.query<mysql.RowDataPacket[]>(
        "SELECT id, created_by FROM mock_tests WHERE id = ? LIMIT 1",
        [mockTestId]
      );
      if (testRows.length > 0 && Number(testRows[0].created_by) !== admin.id) {
        return forbiddenResponse("You can only delete questions from mock tests you created.");
      }
    }

    const [result] = await pool.query<mysql.ResultSetHeader>(
      "DELETE FROM mock_test_questions WHERE mock_test_id = ?",
      [mockTestId]
    );

    await recordAdminAuditLog(
      admin,
      "DELETE_QUESTIONS_BULK",
      "question",
      mockTestId,
      `Deleted ${result.affectedRows} question(s) from test #${mockTestId}`
    );

    return NextResponse.json({
      success: true,
      deletedCount: result.affectedRows,
    });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/questions error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete questions for mock test." },
      { status: 500 }
    );
  }
}
