import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureMockTestsTables, getPool } from "@/lib/db";
import { verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import { isFullDataAccess } from "@/lib/adminRbac";
import {
  fetchAllMockTestsFromDb,
  fetchSingleMockTestFromDb,
  validateAndSanitizeSections,
} from "@/lib/mockTestHelpers";

export async function GET(request: NextRequest) {
  try {
    const admin = await verifyAdminSession(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized admin session." },
        { status: 401 }
      );
    }

    await ensureMockTestsTables();
    const scopeAdminId = isFullDataAccess(admin) ? undefined : admin.id;
    const tests = await fetchAllMockTestsFromDb(scopeAdminId);

    return NextResponse.json(
      {
        success: true,
        tests,
        syncedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/admin/mock-tests error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load mock tests from database." },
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

    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const category = typeof body.category === "string" ? body.category.trim() : "";
    const examName = typeof body.examName === "string" ? body.examName.trim() : "";
    const totalMarks = Number(body.totalMarks);
    const negativeMarking =
      typeof body.negativeMarking === "string" && body.negativeMarking.trim()
        ? body.negativeMarking.trim()
        : "0.50 marks";
    const isFree = typeof body.isFree === "boolean" ? body.isFree : true;
    const rawLanguages = Array.isArray(body.languages) ? body.languages : ["English", "Hindi"];
    const sanitizedLanguages = Array.from(
      new Set(
        rawLanguages
          .map((l: unknown) => (typeof l === "string" ? l.trim() : ""))
          .filter((l: string) => l.length > 0)
      )
    );
    if (sanitizedLanguages.length === 0) {
      return NextResponse.json(
        { success: false, error: "Please select at least one question language." },
        { status: 400 }
      );
    }
    const languagesCsv = sanitizedLanguages.join(",");

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Mock test name is required." },
        { status: 400 }
      );
    }
    if (!category) {
      return NextResponse.json(
        { success: false, error: "Exam category is required." },
        { status: 400 }
      );
    }

    const sectionCheck = validateAndSanitizeSections(body.sections);
    if (!sectionCheck.valid) {
      return NextResponse.json(
        { success: false, error: sectionCheck.error },
        { status: 400 }
      );
    }

    await ensureMockTestsTables();
    const pool = await getPool();
    const conn = await pool.getConnection();

    let insertedId = 0;
    try {
      await conn.beginTransaction();

      const baseSlug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60);
      const uniqueSlug = `${baseSlug || "mock-test"}-${Date.now()}`;

      const finalTotalMarks =
        Number.isFinite(totalMarks) && totalMarks > 0
          ? Math.floor(totalMarks)
          : sectionCheck.totalQuestions * 2;

      const [result] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO mock_tests
          (slug, title, category_code, exam_name, total_questions, total_duration_minutes, total_marks, negative_marking, is_free, languages, participants, rating, tag, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 5.0, ?, ?)`,
        [
          uniqueSlug,
          title,
          category,
          examName || category,
          sectionCheck.totalQuestions,
          sectionCheck.totalDuration,
          finalTotalMarks,
          negativeMarking,
          isFree ? 1 : 0,
          languagesCsv,
          isFree ? "Free Test" : "Pro Pass",
          admin.id,
        ]
      );

      insertedId = result.insertId;

      for (let idx = 0; idx < sectionCheck.sections.length; idx++) {
        const sec = sectionCheck.sections[idx];
        await conn.query(
          `INSERT INTO mock_test_sections (mock_test_id, sort_order, name, questions, duration_minutes)
           VALUES (?, ?, ?, ?, ?)`,
          [insertedId, idx + 1, sec.name, sec.questions, sec.durationMinutes]
        );
      }

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    const createdTest = await fetchSingleMockTestFromDb(insertedId);

    await recordAdminAuditLog(
      admin,
      "CREATE_MOCK_TEST",
      "mock_test",
      insertedId,
      `Published mock test "${title}" (${category})`
    );

    return NextResponse.json(
      {
        success: true,
        message: "Mock test series and sections saved successfully.",
        test: createdTest,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("POST /api/admin/mock-tests error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create mock test in database." },
      { status: 500 }
    );
  }
}
