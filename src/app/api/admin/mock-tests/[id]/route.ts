import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureMockTestsTables, getPool } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import { canDeleteMockTests, isFullDataAccess } from "@/lib/adminRbac";
import {
  fetchSingleMockTestFromDb,
  MockTestDbRow,
  validateAndSanitizeSections,
} from "@/lib/mockTestHelpers";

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
    const testId = Number(id);
    if (!Number.isInteger(testId) || testId <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid mock test ID." },
        { status: 400 }
      );
    }

    await ensureMockTestsTables();
    const pool = await getPool();

    const [existingRows] = await pool.query<MockTestDbRow[]>(
      `SELECT id, title, category_code, exam_name, total_questions, total_duration_minutes,
              total_marks, negative_marking, languages, is_free, created_by
       FROM mock_tests
       WHERE id = ? LIMIT 1`,
      [testId]
    );
    if (existingRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Mock test not found." },
        { status: 404 }
      );
    }

    const current = existingRows[0];
    if (!isFullDataAccess(admin) && Number(current.created_by) !== admin.id) {
      return forbiddenResponse("You can only edit mock tests you created.");
    }
    const body = await request.json();

    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : current.title;
    const category =
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : current.category_code;
    const examName =
      typeof body.examName === "string" && body.examName.trim()
        ? body.examName.trim()
        : current.exam_name;
    const totalMarks =
      Number.isFinite(Number(body.totalMarks)) && Number(body.totalMarks) > 0
        ? Math.floor(Number(body.totalMarks))
        : Number(current.total_marks);
    const negativeMarking =
      typeof body.negativeMarking === "string" && body.negativeMarking.trim()
        ? body.negativeMarking.trim()
        : current.negative_marking;
    const isFree =
      typeof body.isFree === "boolean" ? body.isFree : Boolean(current.is_free);

    let languagesCsv = String(current.languages || "English,Hindi");
    if (body.languages !== undefined) {
      const rawLangs = Array.isArray(body.languages) ? body.languages : [];
      const sanitizedLangs = Array.from(
        new Set(
          rawLangs
            .map((l: unknown) => (typeof l === "string" ? l.trim() : ""))
            .filter((l: string) => l.length > 0)
        )
      );
      if (sanitizedLangs.length === 0) {
        return NextResponse.json(
          { success: false, error: "Please select at least one question language." },
          { status: 400 }
        );
      }
      languagesCsv = sanitizedLangs.join(",");
    }

    let totalQuestions = Number(current.total_questions);
    let totalDuration = Number(current.total_duration_minutes);
    let validatedSections: { name: string; questions: number; durationMinutes: number }[] | null =
      null;

    if (body.sections !== undefined) {
      const check = validateAndSanitizeSections(body.sections);
      if (!check.valid) {
        return NextResponse.json(
          { success: false, error: check.error },
          { status: 400 }
        );
      }
      validatedSections = check.sections;
      totalQuestions = check.totalQuestions;
      totalDuration = check.totalDuration;
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        `UPDATE mock_tests
         SET title = ?, category_code = ?, exam_name = ?, total_questions = ?,
             total_duration_minutes = ?, total_marks = ?, negative_marking = ?,
             languages = ?, is_free = ?, tag = ?
         WHERE id = ?`,
        [
          title,
          category,
          examName,
          totalQuestions,
          totalDuration,
          totalMarks,
          negativeMarking,
          languagesCsv,
          isFree ? 1 : 0,
          isFree ? "Free Test" : "Pro Pass",
          testId,
        ]
      );

      if (validatedSections) {
        await conn.query("DELETE FROM mock_test_sections WHERE mock_test_id = ?", [testId]);
        for (let idx = 0; idx < validatedSections.length; idx++) {
          const sec = validatedSections[idx];
          await conn.query(
            `INSERT INTO mock_test_sections (mock_test_id, sort_order, name, questions, duration_minutes)
             VALUES (?, ?, ?, ?, ?)`,
            [testId, idx + 1, sec.name, sec.questions, sec.durationMinutes]
          );
        }
      }

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const updatedTest = await fetchSingleMockTestFromDb(testId);

    await recordAdminAuditLog(
      admin,
      "UPDATE_MOCK_TEST",
      "mock_test",
      testId,
      `Updated mock test "${title}"`
    );

    return NextResponse.json({
      success: true,
      message: "Mock test updated successfully.",
      test: updatedTest,
    });
  } catch (error: unknown) {
    console.error("PATCH /api/admin/mock-tests/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update mock test." },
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
    if (!canDeleteMockTests(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have permission to delete mock tests.");
    }

    const { id } = await context.params;
    const testId = Number(id);
    if (!Number.isInteger(testId) || testId <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid mock test ID." },
        { status: 400 }
      );
    }

    await ensureMockTestsTables();
    const pool = await getPool();

    const [foundRows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id, title, created_by FROM mock_tests WHERE id = ? LIMIT 1",
      [testId]
    );
    if (foundRows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Mock test not found." },
        { status: 404 }
      );
    }
    if (!isFullDataAccess(admin) && Number(foundRows[0].created_by) !== admin.id) {
      return forbiddenResponse("You can only delete mock tests you created.");
    }

    const [result] = await pool.query<mysql.ResultSetHeader>(
      "DELETE FROM mock_tests WHERE id = ?",
      [testId]
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { success: false, error: "Mock test not found." },
        { status: 404 }
      );
    }

    await recordAdminAuditLog(
      admin,
      "DELETE_MOCK_TEST",
      "mock_test",
      testId,
      `Deleted mock test "${String(foundRows[0].title || `#${testId}`)}"`
    );

    return NextResponse.json({
      success: true,
      message: "Mock test deleted from database.",
    });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/mock-tests/[id] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete mock test." },
      { status: 500 }
    );
  }
}
