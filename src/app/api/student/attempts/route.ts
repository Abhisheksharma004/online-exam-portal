import { NextRequest, NextResponse } from "next/server";
import mysql from "mysql2/promise";
import { ensureAttemptsTable, getPool } from "@/lib/db";
import { verifyStudentSession } from "@/lib/studentAuth";
import { fetchSingleMockTestFromDb } from "@/lib/mockTestHelpers";
import { fetchAllQuestionsFromDb } from "@/lib/questionHelpers";

interface AttemptDbRow extends mysql.RowDataPacket {
  id: number;
  student_id: number;
  mock_test_id: number;
  score: number | string;
  total_marks: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
  accuracy: number | string;
  time_spent_seconds: number;
  answers_json?: string;
  subject_breakdown_json: string;
  submitted_at: Date | string;
  mock_test_title: string;
  mock_test_slug: string;
  category_code: string;
}

function serializeAttemptRow(
  row: AttemptDbRow,
  rankInfo?: { rank: number; totalCandidates: number }
) {
  let subjectBreakdown: {
    subject: string;
    score: string;
    accuracy: string;
    topperScore: string;
  }[] = [];

  try {
    const parsed = JSON.parse(String(row.subject_breakdown_json || "[]")) as unknown;
    if (Array.isArray(parsed)) {
      subjectBreakdown = parsed as typeof subjectBreakdown;
    }
  } catch {
    subjectBreakdown = [];
  }

  const totalCand = Math.max(1, rankInfo?.totalCandidates || 1);
  const rank = Math.max(1, rankInfo?.rank || 1);
  const percentile =
    totalCand === 1
      ? 100
      : Number((((totalCand - rank) / totalCand) * 100).toFixed(1));

  return {
    id: `ATT-${row.id}`,
    dbId: Number(row.id),
    testId: String(row.mock_test_slug || row.mock_test_id),
    mockTestId: Number(row.mock_test_id),
    testTitle: String(row.mock_test_title || ""),
    category: String(row.category_code || ""),
    date: row.submitted_at
      ? new Date(row.submitted_at).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "",
    submittedAt: row.submitted_at
      ? new Date(row.submitted_at).toISOString()
      : new Date().toISOString(),
    score: Number(row.score) || 0,
    totalMarks: Number(row.total_marks) || 0,
    accuracy: Number(row.accuracy) || 0,
    percentile,
    airRank: rank,
    totalCandidates: totalCand,
    timeSpentMinutes: Math.max(1, Math.round((Number(row.time_spent_seconds) || 0) / 60)),
    timeSpentSeconds: Number(row.time_spent_seconds) || 0,
    correctCount: Number(row.correct_count) || 0,
    incorrectCount: Number(row.incorrect_count) || 0,
    unattemptedCount: Number(row.unattempted_count) || 0,
    subjectBreakdown,
  };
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

    await ensureAttemptsTable();
    const pool = await getPool();

    const leaderboardMockTestIdParam = request.nextUrl.searchParams.get("leaderboardMockTestId");
    if (leaderboardMockTestIdParam) {
      const lbTestId = Number(leaderboardMockTestIdParam);
      if (!Number.isInteger(lbTestId) || lbTestId <= 0) {
        return NextResponse.json(
          { success: false, error: "Invalid mockTestId for leaderboard." },
          { status: 400 }
        );
      }

      const [lbRows] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT a.id, a.student_id, a.score, a.total_marks, a.accuracy, a.time_spent_seconds,
                a.submitted_at, s.name AS student_name
         FROM mock_test_attempts a
         INNER JOIN students s ON a.student_id = s.id
         WHERE a.mock_test_id = ?
         ORDER BY a.score DESC, a.time_spent_seconds ASC, a.id ASC
         LIMIT 10`,
        [lbTestId]
      );

      const leaderboard = lbRows.map((r, idx) => ({
        rank: idx + 1,
        attemptId: `ATT-${r.id}`,
        studentName: String(r.student_name || "Aspirant"),
        score: Number(r.score) || 0,
        totalMarks: Number(r.total_marks) || 0,
        accuracy: Number(r.accuracy) || 0,
        timeSpentMinutes: Math.max(1, Math.round((Number(r.time_spent_seconds) || 0) / 60)),
        isCurrentStudent: Number(r.student_id) === student.id,
      }));

      return NextResponse.json(
        { success: true, leaderboard },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const attemptIdParam = request.nextUrl.searchParams.get("attemptId");
    if (attemptIdParam) {
      const numericAttemptId = Number(String(attemptIdParam).replace(/^ATT-/i, ""));
      if (!Number.isInteger(numericAttemptId) || numericAttemptId <= 0) {
        return NextResponse.json(
          { success: false, error: "Invalid attempt ID." },
          { status: 400 }
        );
      }

      const [attRows] = await pool.query<AttemptDbRow[]>(
        `SELECT a.id, a.student_id, a.mock_test_id, a.score, a.total_marks,
                a.correct_count, a.incorrect_count, a.unattempted_count,
                a.accuracy, a.time_spent_seconds, a.answers_json, a.subject_breakdown_json, a.submitted_at,
                m.title AS mock_test_title, m.slug AS mock_test_slug, m.category_code
         FROM mock_test_attempts a
         INNER JOIN mock_tests m ON a.mock_test_id = m.id
         WHERE a.id = ? AND a.student_id = ?
         LIMIT 1`,
        [numericAttemptId, student.id]
      );

      if (attRows.length === 0) {
        return NextResponse.json(
          { success: false, error: "Attempt not found." },
          { status: 404 }
        );
      }

      const attRow = attRows[0];
      let savedAnswers: Record<string, number> = {};
      try {
        savedAnswers = JSON.parse(String(attRow.answers_json || "{}")) as Record<string, number>;
      } catch {
        savedAnswers = {};
      }

      const questions = await fetchAllQuestionsFromDb(Number(attRow.mock_test_id));
      const mockTest = await fetchSingleMockTestFromDb(Number(attRow.mock_test_id));
      const sectionOrderMap = new Map<string, number>();
      (mockTest?.sections || []).forEach((sec, idx) => sectionOrderMap.set(sec.name, idx));
      const orderedQuestions = [...questions].sort((a, b) => {
        const secA = sectionOrderMap.get(a.sectionName) ?? 999;
        const secB = sectionOrderMap.get(b.sectionName) ?? 999;
        if (secA !== secB) return secA - secB;
        return (a.slotIndex ?? 0) - (b.slotIndex ?? 0) || a.id - b.id;
      });

      const reviewQuestions = orderedQuestions.map((q) => {
        const rawSel = savedAnswers[String(q.id)];
        const selectedOption =
          rawSel !== undefined && rawSel !== null && Number.isInteger(Number(rawSel))
            ? Number(rawSel)
            : null;
        return {
          id: q.id,
          sectionName: q.sectionName,
          questionText: q.questionEn,
          options: q.optionsEn,
          correctOption: q.correctOption,
          selectedOption,
          marks: q.marks,
          negativeMarks: q.negativeMarks,
          explanation: q.explanation || "",
        };
      });

      return NextResponse.json(
        {
          success: true,
          attempt: serializeAttemptRow(attRow),
          reviewQuestions,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const [rows] = await pool.query<AttemptDbRow[]>(
      `SELECT a.id, a.student_id, a.mock_test_id, a.score, a.total_marks,
              a.correct_count, a.incorrect_count, a.unattempted_count,
              a.accuracy, a.time_spent_seconds, a.subject_breakdown_json, a.submitted_at,
              m.title AS mock_test_title, m.slug AS mock_test_slug, m.category_code
       FROM mock_test_attempts a
       INNER JOIN mock_tests m ON a.mock_test_id = m.id
       WHERE a.student_id = ?
       ORDER BY a.submitted_at DESC, a.id DESC`,
      [student.id]
    );

    const attempts = [];
    for (const row of rows) {
      const [rankRows] = await pool.query<mysql.RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) + 1 FROM mock_test_attempts o WHERE o.mock_test_id = ? AND o.score > ?) AS rank_pos,
           (SELECT COUNT(*) FROM mock_test_attempts o WHERE o.mock_test_id = ?) AS total_cand`,
        [row.mock_test_id, row.score, row.mock_test_id]
      );
      const rank = Number(rankRows[0]?.rank_pos) || 1;
      const totalCandidates = Number(rankRows[0]?.total_cand) || 1;
      attempts.push(serializeAttemptRow(row, { rank, totalCandidates }));
    }

    return NextResponse.json(
      { success: true, attempts },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/student/attempts error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load exam attempts." },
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

    await ensureAttemptsTable();
    const mockTest = await fetchSingleMockTestFromDb(mockTestId);
    if (!mockTest) {
      return NextResponse.json(
        { success: false, error: "Mock test not found." },
        { status: 404 }
      );
    }

    const questions = await fetchAllQuestionsFromDb(mockTestId);
    if (questions.length === 0) {
      return NextResponse.json(
        { success: false, error: "Mock test has no questions to evaluate." },
        { status: 400 }
      );
    }

    const sectionOrderMap = new Map<string, number>();
    (mockTest.sections || []).forEach((sec, idx) => {
      sectionOrderMap.set(sec.name, idx);
    });
    const orderedQuestions = [...questions].sort((a, b) => {
      const secA = sectionOrderMap.get(a.sectionName) ?? 999;
      const secB = sectionOrderMap.get(b.sectionName) ?? 999;
      if (secA !== secB) return secA - secB;
      return (a.slotIndex ?? 0) - (b.slotIndex ?? 0) || a.id - b.id;
    });

    const rawAnswers: Record<string, unknown> =
      body.answers && typeof body.answers === "object" ? body.answers : {};
    const timeSpentSeconds = Math.max(
      1,
      Math.floor(Number(body.timeSpentSeconds) || 0)
    );

    let totalScore = 0;
    let totalPossibleMarks = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unattemptedCount = 0;

    const sectionStats = new Map<
      string,
      { score: number; maxMarks: number; correct: number; attempted: number }
    >();

    const sanitizedAnswers: Record<string, number> = {};
    const reviewQuestions = orderedQuestions.map((q) => {
      const qMarks = Number(q.marks) || 1;
      const qNeg = Number(q.negativeMarks) || 0;
      totalPossibleMarks += qMarks;

      const secStat = sectionStats.get(q.sectionName) || {
        score: 0,
        maxMarks: 0,
        correct: 0,
        attempted: 0,
      };
      secStat.maxMarks += qMarks;

      const rawSel = rawAnswers[String(q.id)];
      const hasSelected =
        rawSel !== undefined &&
        rawSel !== null &&
        Number.isInteger(Number(rawSel)) &&
        Number(rawSel) >= 0 &&
        Number(rawSel) < q.optionsEn.length;

      let selectedOption: number | null = null;
      if (hasSelected) {
        selectedOption = Number(rawSel);
        sanitizedAnswers[String(q.id)] = selectedOption;
        secStat.attempted += 1;

        if (selectedOption === q.correctOption) {
          correctCount += 1;
          totalScore += qMarks;
          secStat.correct += 1;
          secStat.score += qMarks;
        } else {
          incorrectCount += 1;
          totalScore -= qNeg;
          secStat.score -= qNeg;
        }
      } else {
        unattemptedCount += 1;
      }

      sectionStats.set(q.sectionName, secStat);

      return {
        id: q.id,
        sectionName: q.sectionName,
        questionText: q.questionEn,
        options: q.optionsEn,
        correctOption: q.correctOption,
        selectedOption,
        marks: qMarks,
        negativeMarks: qNeg,
        explanation: q.explanation || "",
      };
    });

    const attemptedTotal = correctCount + incorrectCount;
    const accuracy =
      attemptedTotal > 0 ? Number(((correctCount / attemptedTotal) * 100).toFixed(1)) : 0;
    const roundedScore = Number(totalScore.toFixed(2));
    const finalTotalMarks = Math.round(
      mockTest.totalMarks > 0 ? mockTest.totalMarks : totalPossibleMarks
    );

    const subjectBreakdown = Array.from(sectionStats.entries()).map(([subject, st]) => {
      const secAcc =
        st.attempted > 0 ? Math.round((st.correct / st.attempted) * 100) : 0;
      const maxRounded = Number(st.maxMarks.toFixed(0));
      return {
        subject,
        score: `${Number(st.score.toFixed(2))} / ${maxRounded}`,
        accuracy: `${secAcc}%`,
        topperScore: `${maxRounded} / ${maxRounded}`,
      };
    });

    const pool = await getPool();
    const [ins] = await pool.query<mysql.ResultSetHeader>(
      `INSERT INTO mock_test_attempts
        (student_id, mock_test_id, score, total_marks, correct_count, incorrect_count,
         unattempted_count, accuracy, time_spent_seconds, answers_json, subject_breakdown_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        student.id,
        mockTestId,
        roundedScore,
        finalTotalMarks,
        correctCount,
        incorrectCount,
        unattemptedCount,
        accuracy,
        timeSpentSeconds,
        JSON.stringify(sanitizedAnswers),
        JSON.stringify(subjectBreakdown),
      ]
    );

    // Ensure enrolled & increment real Attempts count
    await pool.query(
      "INSERT IGNORE INTO mock_test_enrollments (student_id, mock_test_id, status) VALUES (?, ?, 'completed')",
      [student.id, mockTestId]
    );
    await pool.query(
      "UPDATE mock_test_enrollments SET status = 'completed' WHERE student_id = ? AND mock_test_id = ?",
      [student.id, mockTestId]
    );
    await pool.query(
      "UPDATE mock_tests SET participants = participants + 1 WHERE id = ?",
      [mockTestId]
    );

    const [savedRows] = await pool.query<AttemptDbRow[]>(
      `SELECT a.id, a.student_id, a.mock_test_id, a.score, a.total_marks,
              a.correct_count, a.incorrect_count, a.unattempted_count,
              a.accuracy, a.time_spent_seconds, a.subject_breakdown_json, a.submitted_at,
              m.title AS mock_test_title, m.slug AS mock_test_slug, m.category_code
       FROM mock_test_attempts a
       INNER JOIN mock_tests m ON a.mock_test_id = m.id
       WHERE a.id = ? LIMIT 1`,
      [ins.insertId]
    );

    const [rankRows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT
         (SELECT COUNT(*) + 1 FROM mock_test_attempts o WHERE o.mock_test_id = ? AND o.score > ?) AS rank_pos,
         (SELECT COUNT(*) FROM mock_test_attempts o WHERE o.mock_test_id = ?) AS total_cand`,
      [mockTestId, roundedScore, mockTestId]
    );
    const rank = Number(rankRows[0]?.rank_pos) || 1;
    const totalCandidates = Number(rankRows[0]?.total_cand) || 1;

    return NextResponse.json(
      {
        success: true,
        attempt: savedRows[0]
          ? serializeAttemptRow(savedRows[0], { rank, totalCandidates })
          : null,
        reviewQuestions,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error("POST /api/student/attempts error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit exam attempt." },
      { status: 500 }
    );
  }
}
