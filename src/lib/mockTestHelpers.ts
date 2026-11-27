import mysql from "mysql2/promise";
import { getPool } from "@/lib/db";
import { MockTest, TestSection } from "@/types/exam";

export interface MockTestDbRow extends mysql.RowDataPacket {
  id: number;
  slug: string;
  title: string;
  category_code: string;
  exam_name: string;
  total_questions: number;
  total_duration_minutes: number;
  total_marks: number;
  negative_marking: string;
  is_free: number | boolean;
  languages: string;
  participants: number;
  rating: number | string;
  tag: string;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface MockTestSectionDbRow extends mysql.RowDataPacket {
  id: number;
  mock_test_id: number;
  sort_order: number;
  name: string;
  questions: number;
  duration_minutes: number;
}

export function serializeMockTestRow(
  row: MockTestDbRow,
  sectionRows: MockTestSectionDbRow[]
): MockTest {
  const sections: TestSection[] = sectionRows
    .filter((s) => Number(s.mock_test_id) === Number(row.id))
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    .map((s) => ({
      id: String(s.id),
      name: String(s.name),
      questions: Number(s.questions) || 0,
      durationMinutes: Number(s.duration_minutes) || 0,
    }));

  const languages = String(row.languages || "English,Hindi")
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean);

  return {
    dbId: Number(row.id),
    id: String(row.slug || row.id),
    title: String(row.title),
    category: String(row.category_code),
    examName: String(row.exam_name),
    questions: Number(row.total_questions) || 0,
    durationMinutes: Number(row.total_duration_minutes) || 0,
    totalMarks: Number(row.total_marks) || 0,
    negativeMarking: String(row.negative_marking || "0.50 marks"),
    sections,
    languages: languages.length > 0 ? languages : ["English", "Hindi"],
    isFree: Boolean(row.is_free),
    participants: Number(row.participants) || 0,
    rating: Number(row.rating) || 5.0,
    tag: String(row.tag || "Live Now"),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function fetchAllMockTestsFromDb(): Promise<MockTest[]> {
  const pool = await getPool();
  const [testRows] = await pool.query<MockTestDbRow[]>(
    `SELECT id, slug, title, category_code, exam_name, total_questions, total_duration_minutes,
            total_marks, negative_marking, is_free, languages, participants, rating, tag,
            created_at, updated_at
     FROM mock_tests
     ORDER BY created_at DESC, id DESC`
  );

  if (testRows.length === 0) return [];

  const [sectionRows] = await pool.query<MockTestSectionDbRow[]>(
    `SELECT id, mock_test_id, sort_order, name, questions, duration_minutes
     FROM mock_test_sections
     ORDER BY sort_order ASC, id ASC`
  );

  return testRows.map((row) => serializeMockTestRow(row, sectionRows));
}

export async function fetchSingleMockTestFromDb(testId: number): Promise<MockTest | null> {
  const pool = await getPool();
  const [testRows] = await pool.query<MockTestDbRow[]>(
    `SELECT id, slug, title, category_code, exam_name, total_questions, total_duration_minutes,
            total_marks, negative_marking, is_free, languages, participants, rating, tag,
            created_at, updated_at
     FROM mock_tests
     WHERE id = ?
     LIMIT 1`,
    [testId]
  );

  if (testRows.length === 0) return null;

  const [sectionRows] = await pool.query<MockTestSectionDbRow[]>(
    `SELECT id, mock_test_id, sort_order, name, questions, duration_minutes
     FROM mock_test_sections
     WHERE mock_test_id = ?
     ORDER BY sort_order ASC, id ASC`,
    [testId]
  );

  return serializeMockTestRow(testRows[0], sectionRows);
}

export interface SanitizedSectionInput {
  name: string;
  questions: number;
  durationMinutes: number;
}

export function validateAndSanitizeSections(
  rawSections: unknown
): { valid: true; sections: SanitizedSectionInput[]; totalQuestions: number; totalDuration: number } | { valid: false; error: string } {
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    return { valid: false, error: "Please add at least one test section." };
  }

  const sanitized: SanitizedSectionInput[] = [];
  for (let i = 0; i < rawSections.length; i++) {
    const item = rawSections[i] as Record<string, unknown>;
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    const questions = Number(item?.questions);
    const durationMinutes = Number(item?.durationMinutes);

    if (!name) {
      return { valid: false, error: `Section ${i + 1} name is required.` };
    }
    if (!Number.isFinite(questions) || questions <= 0) {
      return { valid: false, error: `Section "${name}" must have more than 0 questions.` };
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      return { valid: false, error: `Section "${name}" must have duration > 0 mins.` };
    }

    sanitized.push({
      name,
      questions: Math.floor(questions),
      durationMinutes: Math.floor(durationMinutes),
    });
  }

  const totalQuestions = sanitized.reduce((sum, s) => sum + s.questions, 0);
  const totalDuration = sanitized.reduce((sum, s) => sum + s.durationMinutes, 0);

  return {
    valid: true,
    sections: sanitized,
    totalQuestions,
    totalDuration,
  };
}
