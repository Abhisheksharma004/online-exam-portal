import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureMockTestsTables, getPool } from "@/lib/db";
import { verifyStudentSession } from "@/lib/studentAuth";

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

    await ensureMockTestsTables();
    const pool = await getPool();

    const [result] = await pool.query<mysql.ResultSetHeader>(
      "UPDATE mock_tests SET participants = participants + 1 WHERE id = ?",
      [mockTestId]
    );
    if (result.affectedRows === 0) {
      return NextResponse.json(
        { success: false, error: "Mock test not found." },
        { status: 404 }
      );
    }

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT participants, rating FROM mock_tests WHERE id = ? LIMIT 1",
      [mockTestId]
    );

    return NextResponse.json({
      success: true,
      attemptsCount: Number(rows[0]?.participants) || 0,
      rating: Number(rows[0]?.rating) || 5.0,
    });
  } catch (error: unknown) {
    console.error("POST /api/student/attempts error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to record test attempt." },
      { status: 500 }
    );
  }
}
