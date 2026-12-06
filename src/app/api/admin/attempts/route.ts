import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureAttemptsTable, getPool } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import { canDeleteAttempts, isFullDataAccess } from "@/lib/adminRbac";
import { AdminAttemptRecord } from "@/types/exam";

interface AdminAttemptJoinRow extends mysql.RowDataPacket {
  attempt_id: number;
  student_id: number;
  mock_test_id: number;
  score: number | string;
  total_marks: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
  accuracy: number | string;
  time_spent_seconds: number;
  submitted_at: Date | string;
  student_name: string;
  student_email: string;
  mock_test_title: string;
  mock_test_category: string;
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

    await ensureAttemptsTable();
    const pool = await getPool();

    const filterMockIdParam = request.nextUrl.searchParams.get("mockTestId");
    const filterMockId = filterMockIdParam ? Number(filterMockIdParam) : 0;

    const conditions: string[] = [];
    const params: number[] = [];

    if (Number.isInteger(filterMockId) && filterMockId > 0) {
      conditions.push("a.mock_test_id = ?");
      params.push(filterMockId);
    }
    if (!isFullDataAccess(admin)) {
      conditions.push("m.created_by = ?");
      params.push(admin.id);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [rows] = await pool.query<AdminAttemptJoinRow[]>(
      `SELECT a.id AS attempt_id, a.student_id, a.mock_test_id,
              a.score, a.total_marks, a.correct_count, a.incorrect_count, a.unattempted_count,
              a.accuracy, a.time_spent_seconds, a.submitted_at,
              s.name AS student_name, s.email AS student_email,
              m.title AS mock_test_title, m.category_code AS mock_test_category
       FROM mock_test_attempts a
       INNER JOIN students s ON a.student_id = s.id
       INNER JOIN mock_tests m ON a.mock_test_id = m.id
       ${whereClause}
       ORDER BY a.submitted_at DESC, a.id DESC`,
      params
    );

    // Compute accurate per-test rank by score DESC, fastest time ASC
    const byTestMap = new Map<number, AdminAttemptJoinRow[]>();
    for (const row of rows) {
      const mId = Number(row.mock_test_id);
      const list = byTestMap.get(mId) || [];
      list.push(row);
      byTestMap.set(mId, list);
    }

    const rankLookup = new Map<number, { rank: number; total: number }>();
    for (const [, list] of byTestMap) {
      const sorted = [...list].sort((a, b) => {
        const diffScore = Number(b.score) - Number(a.score);
        if (diffScore !== 0) return diffScore;
        const diffTime = Number(a.time_spent_seconds) - Number(b.time_spent_seconds);
        if (diffTime !== 0) return diffTime;
        return Number(a.attempt_id) - Number(b.attempt_id);
      });
      sorted.forEach((item, index) => {
        rankLookup.set(Number(item.attempt_id), {
          rank: index + 1,
          total: sorted.length,
        });
      });
    }

    const attempts: AdminAttemptRecord[] = rows.map((row) => {
      const attemptId = Number(row.attempt_id);
      const rankMeta = rankLookup.get(attemptId) || { rank: 1, total: 1 };
      return {
        attemptId,
        studentId: Number(row.student_id),
        studentName: String(row.student_name),
        studentEmail: String(row.student_email),
        mockTestId: Number(row.mock_test_id),
        mockTestTitle: String(row.mock_test_title),
        categoryCode: String(row.mock_test_category),
        score: Number(row.score),
        totalMarks: Number(row.total_marks) || 0,
        accuracy: Math.round(Number(row.accuracy) || 0),
        correctCount: Number(row.correct_count) || 0,
        incorrectCount: Number(row.incorrect_count) || 0,
        unattemptedCount: Number(row.unattempted_count) || 0,
        timeSpentMinutes: Math.max(1, Math.round((Number(row.time_spent_seconds) || 60) / 60)),
        rank: rankMeta.rank,
        totalTestCandidates: rankMeta.total,
        submittedAt: row.submitted_at
          ? new Date(row.submitted_at).toISOString()
          : new Date().toISOString(),
      };
    });

    return NextResponse.json(
      {
        success: true,
        attempts,
        totalAttempts: attempts.length,
        syncedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/admin/attempts error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load submitted test attempts." },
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
    if (!canDeleteAttempts(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have permission to delete student attempt records.");
    }

    await ensureAttemptsTable();
    const pool = await getPool();

    const attemptIdParam = request.nextUrl.searchParams.get("attemptId");
    const mockTestIdParam = request.nextUrl.searchParams.get("mockTestId");

    if (attemptIdParam) {
      const attemptId = Number(attemptIdParam);
      if (!Number.isInteger(attemptId) || attemptId <= 0) {
        return NextResponse.json(
          { success: false, error: "Valid attemptId is required." },
          { status: 400 }
        );
      }

      const [found] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT a.mock_test_id, m.created_by AS mock_test_created_by
         FROM mock_test_attempts a
         LEFT JOIN mock_tests m ON a.mock_test_id = m.id
         WHERE a.id = ? LIMIT 1`,
        [attemptId]
      );
      if (found.length === 0) {
        return NextResponse.json(
          { success: false, error: "Attempt record not found." },
          { status: 404 }
        );
      }
      if (!isFullDataAccess(admin) && Number(found[0].mock_test_created_by) !== admin.id) {
        return forbiddenResponse("You can only delete attempts for mock tests you created.");
      }

      const mockTestId = Number(found[0].mock_test_id);
      await pool.query("DELETE FROM mock_test_attempts WHERE id = ?", [attemptId]);
      await pool.query(
        "UPDATE mock_tests SET participants = GREATEST(0, participants - 1) WHERE id = ?",
        [mockTestId]
      );

      await recordAdminAuditLog(
        admin,
        "DELETE_ATTEMPT",
        "attempt",
        attemptId,
        `Deleted attempt #${attemptId} for test #${mockTestId}`
      );

      return NextResponse.json({
        success: true,
        deletedAttemptId: attemptId,
      });
    }

    if (mockTestIdParam) {
      const mockTestId = Number(mockTestIdParam);
      if (!Number.isInteger(mockTestId) || mockTestId <= 0) {
        return NextResponse.json(
          { success: false, error: "Valid mockTestId is required." },
          { status: 400 }
        );
      }

      if (!isFullDataAccess(admin)) {
        const [testRows] = await pool.query<mysql.RowDataPacket[]>(
          "SELECT created_by FROM mock_tests WHERE id = ? LIMIT 1",
          [mockTestId]
        );
        if (testRows.length > 0 && Number(testRows[0].created_by) !== admin.id) {
          return forbiddenResponse("You can only clear attempts for mock tests you created.");
        }
      }

      await pool.query("DELETE FROM mock_test_attempts WHERE mock_test_id = ?", [mockTestId]);
      await pool.query("UPDATE mock_tests SET participants = 0 WHERE id = ?", [mockTestId]);

      await recordAdminAuditLog(
        admin,
        "CLEAR_TEST_ATTEMPTS",
        "attempt",
        mockTestId,
        `Cleared all attempts for test #${mockTestId}`
      );

      return NextResponse.json({
        success: true,
        clearedMockTestId: mockTestId,
      });
    }

    return NextResponse.json(
      { success: false, error: "attemptId or mockTestId query parameter is required." },
      { status: 400 }
    );
  } catch (error: unknown) {
    console.error("DELETE /api/admin/attempts error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete attempt record." },
      { status: 500 }
    );
  }
}
