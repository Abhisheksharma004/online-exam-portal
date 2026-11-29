import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureRatingsTable, getPool } from "@/lib/db";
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
    const ratingValue = Number(body.rating);

    if (!Number.isInteger(mockTestId) || mockTestId <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid mock test ID is required." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(ratingValue) || ratingValue < 1 || ratingValue > 5) {
      return NextResponse.json(
        { success: false, error: "Rating must be between 1 and 5 stars." },
        { status: 400 }
      );
    }

    await ensureRatingsTable();
    const pool = await getPool();

    const [exists] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT id FROM mock_tests WHERE id = ? LIMIT 1",
      [mockTestId]
    );
    if (exists.length === 0) {
      return NextResponse.json(
        { success: false, error: "Mock test not found." },
        { status: 404 }
      );
    }

    await pool.query(
      `INSERT INTO mock_test_ratings (student_id, mock_test_id, rating)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating)`,
      [student.id, mockTestId, ratingValue]
    );

    const [avgRows] = await pool.query<mysql.RowDataPacket[]>(
      "SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS total_reviews FROM mock_test_ratings WHERE mock_test_id = ?",
      [mockTestId]
    );
    const newAvgRating = Number(avgRows[0]?.avg_rating) || ratingValue;

    await pool.query(
      "UPDATE mock_tests SET rating = ? WHERE id = ?",
      [newAvgRating, mockTestId]
    );

    return NextResponse.json({
      success: true,
      rating: newAvgRating,
      userRating: ratingValue,
      totalReviews: Number(avgRows[0]?.total_reviews) || 1,
    });
  } catch (error: unknown) {
    console.error("POST /api/student/ratings error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save test rating." },
      { status: 500 }
    );
  }
}
