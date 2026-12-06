import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureAttemptsTable, ensureEnrollmentsTable, getPool } from "@/lib/db";
import { forbiddenResponse, verifyAdminSession } from "@/lib/adminAuth";
import { recordAdminAuditLog } from "@/lib/adminAudit";
import { canManageEnrollments, isFullDataAccess } from "@/lib/adminRbac";
import { EnrolledTestSummary, RegisteredStudentSummary, StudentEnrollmentGroup } from "@/types/exam";

interface AdminEnrollmentJoinRow extends mysql.RowDataPacket {
  enrollment_id: number;
  student_id: number;
  mock_test_id: number;
  status: string;
  enrolled_at: Date | string;
  student_name: string;
  student_email: string;
  student_phone: string;
  student_target_exam: string;
  student_pass_tier: string;
  student_city: string | null;
  student_state: string | null;
  mock_test_title: string;
  mock_test_category: string;
  mock_test_exam_name: string;
  total_questions: number;
  total_marks: number;
  latest_score: number | string | null;
  latest_accuracy: number | string | null;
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
    if (!canManageEnrollments(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have access to Aspirants Directory.");
    }

    await ensureEnrollmentsTable();
    await ensureAttemptsTable();
    const pool = await getPool();

    const fullAccess = isFullDataAccess(admin);
    const enrollmentWhere = fullAccess ? "" : "WHERE m.created_by = ?";
    const enrollmentParams = fullAccess ? [] : [admin.id];

    const [rows] = await pool.query<AdminEnrollmentJoinRow[]>(
      `SELECT e.id AS enrollment_id, e.student_id, e.mock_test_id, e.status, e.enrolled_at,
              s.name AS student_name, s.email AS student_email, s.phone AS student_phone,
              s.target_exam AS student_target_exam, s.pass_tier AS student_pass_tier,
              s.city AS student_city, s.state AS student_state,
              m.title AS mock_test_title, m.category_code AS mock_test_category,
              m.exam_name AS mock_test_exam_name, m.total_questions, m.total_marks,
              (SELECT a.score FROM mock_test_attempts a
               WHERE a.student_id = e.student_id AND a.mock_test_id = e.mock_test_id
               ORDER BY a.submitted_at DESC, a.id DESC LIMIT 1) AS latest_score,
              (SELECT a.accuracy FROM mock_test_attempts a
               WHERE a.student_id = e.student_id AND a.mock_test_id = e.mock_test_id
               ORDER BY a.submitted_at DESC, a.id DESC LIMIT 1) AS latest_accuracy
       FROM mock_test_enrollments e
       INNER JOIN students s ON e.student_id = s.id
       INNER JOIN mock_tests m ON e.mock_test_id = m.id
       ${enrollmentWhere}
       ORDER BY e.enrolled_at DESC, e.id DESC`,
      enrollmentParams
    );

    const groupMap = new Map<number, StudentEnrollmentGroup>();

    for (const row of rows) {
      const studentId = Number(row.student_id);
      const enrolledAt = row.enrolled_at
        ? new Date(row.enrolled_at).toISOString()
        : new Date().toISOString();

      const testItem: EnrolledTestSummary = {
        enrollmentId: Number(row.enrollment_id),
        mockTestId: Number(row.mock_test_id),
        mockTestTitle: String(row.mock_test_title),
        categoryCode: String(row.mock_test_category),
        examName: String(row.mock_test_exam_name),
        totalQuestions: Number(row.total_questions) || 0,
        totalMarks: Number(row.total_marks) || 0,
        status: String(row.status || "enrolled"),
        enrolledAt,
        latestScore:
          row.latest_score !== null && row.latest_score !== undefined
            ? Number(row.latest_score)
            : null,
        latestAccuracy:
          row.latest_accuracy !== null && row.latest_accuracy !== undefined
            ? Number(row.latest_accuracy)
            : null,
      };

      const existing = groupMap.get(studentId);
      if (existing) {
        existing.tests.push(testItem);
        existing.totalEnrolled = existing.tests.length;
      } else {
        const city = row.student_city ? String(row.student_city).trim() : "";
        const state = row.student_state ? String(row.student_state).trim() : "";
        const location = [city, state].filter(Boolean).join(", ");
        groupMap.set(studentId, {
          studentId,
          studentName: String(row.student_name),
          studentEmail: String(row.student_email),
          studentPhone: String(row.student_phone || ""),
          targetExam: String(row.student_target_exam || ""),
          passTier: String(row.student_pass_tier || "Free Starter"),
          location,
          totalEnrolled: 1,
          lastEnrolledAt: enrolledAt,
          tests: [testItem],
        });
      }
    }

    const studentWhere = fullAccess
      ? ""
      : "WHERE EXISTS (SELECT 1 FROM mock_test_enrollments e2 INNER JOIN mock_tests m2 ON e2.mock_test_id = m2.id WHERE e2.student_id = s.id AND m2.created_by = ?)";
    const studentParams = fullAccess ? [] : [admin.id];

    const [studentRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT s.id, s.name, s.email, s.phone, s.target_exam, s.pass_tier,
              s.city, s.state, s.is_profile_completed, s.created_at,
              (SELECT COUNT(*) FROM mock_test_enrollments e WHERE e.student_id = s.id) AS enrolled_count,
              (SELECT COUNT(*) FROM mock_test_attempts a WHERE a.student_id = s.id) AS attempt_count
       FROM students s
       ${studentWhere}
       ORDER BY s.created_at DESC, s.id DESC`,
      studentParams
    );

    const registeredStudents: RegisteredStudentSummary[] = studentRows.map((s) => {
      const city = s.city ? String(s.city).trim() : "";
      const state = s.state ? String(s.state).trim() : "";
      return {
        studentId: Number(s.id),
        studentName: String(s.name),
        studentEmail: String(s.email),
        studentPhone: String(s.phone || ""),
        targetExam: String(s.target_exam || ""),
        passTier: String(s.pass_tier || "Free Starter"),
        location: [city, state].filter(Boolean).join(", "),
        isProfileCompleted: Boolean(s.is_profile_completed),
        enrolledCount: Number(s.enrolled_count) || 0,
        attemptCount: Number(s.attempt_count) || 0,
        createdAt: s.created_at ? new Date(s.created_at).toISOString() : new Date().toISOString(),
      };
    });

    return NextResponse.json(
      {
        success: true,
        studentEnrollments: Array.from(groupMap.values()),
        registeredStudents,
        totalEnrollmentRecords: rows.length,
        syncedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/admin/enrollments error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load student enrollments." },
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
    if (!canManageEnrollments(admin.role, admin.permissions)) {
      return forbiddenResponse("You do not have permission to remove student enrollments.");
    }

    const enrollmentIdParam = request.nextUrl.searchParams.get("enrollmentId");
    const enrollmentId = Number(enrollmentIdParam);
    if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid enrollmentId is required." },
        { status: 400 }
      );
    }

    await ensureEnrollmentsTable();
    const pool = await getPool();

    const [found] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT e.mock_test_id, m.created_by AS mock_test_created_by
       FROM mock_test_enrollments e
       LEFT JOIN mock_tests m ON e.mock_test_id = m.id
       WHERE e.id = ? LIMIT 1`,
      [enrollmentId]
    );
    if (found.length === 0) {
      return NextResponse.json(
        { success: false, error: "Enrollment record not found." },
        { status: 404 }
      );
    }
    if (!isFullDataAccess(admin) && Number(found[0].mock_test_created_by) !== admin.id) {
      return forbiddenResponse("You can only remove enrollments for mock tests you created.");
    }

    await pool.query("DELETE FROM mock_test_enrollments WHERE id = ?", [enrollmentId]);

    await recordAdminAuditLog(
      admin,
      "DELETE_ENROLLMENT",
      "enrollment",
      enrollmentId,
      `Removed enrollment #${enrollmentId}`
    );

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/enrollments error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove enrollment." },
      { status: 500 }
    );
  }
}
