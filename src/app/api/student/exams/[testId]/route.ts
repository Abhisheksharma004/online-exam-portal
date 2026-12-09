import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { verifyStudentSession } from "@/lib/studentAuth";
import { fetchSingleMockTestFromDb } from "@/lib/mockTestHelpers";
import { fetchAllQuestionsFromDb } from "@/lib/questionHelpers";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ testId: string }> }
) {
  try {
    const student = await verifyStudentSession(request);
    if (!student) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in first." },
        { status: 401 }
      );
    }

    const { testId } = await context.params;
    const numericId = Number(testId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid mock test ID." },
        { status: 400 }
      );
    }

    const mockTest = await fetchSingleMockTestFromDb(numericId);
    if (!mockTest) {
      return NextResponse.json(
        { success: false, error: "Mock test not found." },
        { status: 404 }
      );
    }

    const savedQuestions = await fetchAllQuestionsFromDb(numericId);
    if (savedQuestions.length === 0) {
      return NextResponse.json(
        { success: false, error: "No questions have been added to this mock test yet." },
        { status: 404 }
      );
    }

    // Order questions by test section sequence then slotIndex
    const sectionOrderMap = new Map<string, number>();
    (mockTest.sections || []).forEach((sec, idx) => {
      sectionOrderMap.set(sec.name, idx);
    });

    const orderedQuestions = [...savedQuestions].sort((a, b) => {
      const secA = sectionOrderMap.get(a.sectionName) ?? 999;
      const secB = sectionOrderMap.get(b.sectionName) ?? 999;
      if (secA !== secB) return secA - secB;
      return (a.slotIndex ?? 0) - (b.slotIndex ?? 0) || a.id - b.id;
    });

    // Omit correctOption during live CBT attempt
    const examQuestions = orderedQuestions.map((q) => ({
      id: q.id,
      sectionName: q.sectionName,
      slotIndex: q.slotIndex,
      questionText: q.questionEn,
      options: q.optionsEn,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      languages: q.languages,
    }));

    return NextResponse.json(
      {
        success: true,
        mockTest,
        questions: examQuestions,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    unstable_rethrow(error);
    console.error("GET /api/student/exams/[testId] error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load exam questions." },
      { status: 500 }
    );
  }
}
