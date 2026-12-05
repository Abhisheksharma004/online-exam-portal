import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureEnrollmentsTable, getPool } from "@/lib/db";
import { verifyStudentSession } from "@/lib/studentAuth";

interface EnrollmentRow extends mysql.RowDataPacket {
  id: number;
  mock_test_id: number;
  status: string;
  enrolled_at: Date | string;
}

export async function GET(request: NextRequest) {
  try {
    const student = await verifyStudentSession(request);
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    await ensureEnrollmentsTable();
    const pool = await getPool();

    const [rows] = await pool.query<EnrollmentRow[]>(
      `SELECT id, mock_test_id, status, enrolled_at
       FROM mock_test_enrollments
       WHERE student_id = ?
       ORDER BY enrolled_at DESC, id DESC`,
      [student.id]
    );

    const enrollments = rows.map((r) => ({
      id: Number(r.id),
      mockTestId: Number(r.mock_test_id),
      status: String(r.status || "enrolled"),
      enrolledAt: r.enrolled_at ? new Date(r.enrolled_at).toISOString() : new Date().toISOString(),
    }));

    return NextResponse.json(
      {
        success: true,
        enrollments,
        enrolledTestIds: enrollments.map((e) => e.mockTestId),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/student/enrollments error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load enrollments." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const student = await verifyStudentSession(request);
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const mockTestId = Number(body.mockTestId);
    if (!Number.isInteger(mockTestId) || mockTestId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid mock test ID is required." },
        { status: 400 }
      );
    }

    await ensureEnrollmentsTable();
    const pool = await getPool();

    const [testExists] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id, title FROM mock_tests WHERE id = ? LIMIT 1",
      [mockTestId]
    );
    if (testExists.length === 0) {
      return NextResponse.json(
        { success: false, error: "Selected mock test does not exist." },
        { status: 404 }
      );
    }

    const [existing] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id FROM mock_test_enrollments WHERE student_id = ? AND mock_test_id = ? LIMIT 1",
      [student.id, mockTestId]
    );

    const alreadyEnrolled = existing.length > 0;
    if (!alreadyEnrolled) {
      await pool.query(
        "INSERT INTO mock_test_enrollments (student_id, mock_test_id, status) VALUES (?, ?, 'enrolled')",
        [student.id, mockTestId]
      );
    }

    const [rows] = await pool.query<EnrollmentRow[]>(
      `SELECT id, mock_test_id, status, enrolled_at
       FROM mock_test_enrollments
       WHERE student_id = ?
       ORDER BY enrolled_at DESC, id DESC`,
      [student.id]
    );

    const enrollments = rows.map((r) => ({
      id: Number(r.id),
      mockTestId: Number(r.mock_test_id),
      status: String(r.status || "enrolled"),
      enrolledAt: r.enrolled_at ? new Date(r.enrolled_at).toISOString() : new Date().toISOString(),
    }));

    return NextResponse.json(
      {
        success: true,
        alreadyEnrolled,
        enrollments,
        enrolledTestIds: enrollments.map((e) => e.mockTestId),
      },
      { status: alreadyEnrolled ? 200 : 201 }
    );
  } catch (error: unknown) {
    console.error("POST /api/student/enrollments error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to enroll in mock test." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const student = await verifyStudentSession(request);
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    const mockTestIdParam = request.nextUrl.searchParams.get("mockTestId");
    const mockTestId = Number(mockTestIdParam);
    if (!Number.isInteger(mockTestId) || mockTestId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid mockTestId query parameter is required." },
        { status: 400 }
      );
    }

    await ensureEnrollmentsTable();
    const pool = await getPool();

    await pool.query(
      "DELETE FROM mock_test_enrollments WHERE student_id = ? AND mock_test_id = ?",
      [student.id, mockTestId]
    );

    const [rows] = await pool.query<EnrollmentRow[]>(
      `SELECT id, mock_test_id, status, enrolled_at
       FROM mock_test_enrollments
       WHERE student_id = ?
       ORDER BY enrolled_at DESC, id DESC`,
      [student.id]
    );

    const enrollments = rows.map((r) => ({
      id: Number(r.id),
      mockTestId: Number(r.mock_test_id),
      status: String(r.status || "enrolled"),
      enrolledAt: r.enrolled_at ? new Date(r.enrolled_at).toISOString() : new Date().toISOString(),
    }));

    return NextResponse.json({
      success: true,
      enrollments,
      enrolledTestIds: enrollments.map((e) => e.mockTestId),
    });
  } catch (error: unknown) {
    console.error("DELETE /api/student/enrollments error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to unenroll from mock test." },
      { status: 500 }
    );
  }
}
