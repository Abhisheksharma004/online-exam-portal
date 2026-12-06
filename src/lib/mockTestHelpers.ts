import mysql from "mysql2/promise";
import { ensureEnrollmentsTable, ensureQuestionsTable, getPool } from "@/lib/db";
import { MockTest, TestSection } from "@/types/exam";

export interface MockTestDbRow extends mysql.RowDataPacket {
  id: number;
  slug: string;
  title: string;
  category_code: string;
  exam_name: string;
  total_questions: number;
  saved_questions_count?: number;
  total_duration_minutes: number;
  total_marks: number;
  negative_marking: string;
  is_free: number | boolean;
  languages: string;
  participants: number;
  enrolled_count?: number;
  rating: number | string;
  tag: string;
  created_by?: number | null;
  created_by_name?: string | null;
  created_by_role?: string | null;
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
    savedQuestionsCount: Number(row.saved_questions_count) || 0,
    durationMinutes: Number(row.total_duration_minutes) || 0,
    totalMarks: Number(row.total_marks) || 0,
    negativeMarking: String(row.negative_marking || "0.50 marks"),
    sections,
    languages: languages.length > 0 ? languages : ["English", "Hindi"],
    isFree: Boolean(row.is_free),
    participants: Number(row.participants) || 0,
    enrolledCount: Number(row.enrolled_count) || 0,
    rating: Number(row.rating) || 5.0,
    tag: String(row.tag || "Live Now"),
    createdBy: row.created_by !== undefined && row.created_by !== null ? Number(row.created_by) : null,
    createdByName: row.created_by_name ? String(row.created_by_name) : null,
    createdByRole: row.created_by_role ? String(row.created_by_role) : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function fetchAllMockTestsFromDb(
  createdByAdminId?: number
): Promise<MockTest[]> {
  await ensureQuestionsTable();
  await ensureEnrollmentsTable();
  const pool = await getPool();
  const params: number[] = [];
  const whereClause =
    createdByAdminId !== undefined && Number.isInteger(createdByAdminId) && createdByAdminId > 0
      ? "WHERE m.created_by = ?"
      : "";
  if (whereClause) params.push(createdByAdminId!);

  const [testRows] = await pool.query<MockTestDbRow[]>(
    `SELECT m.id, m.slug, m.title, m.category_code, m.exam_name, m.total_questions,
            m.total_duration_minutes, m.total_marks, m.negative_marking, m.is_free,
            m.languages, m.participants, m.rating, m.tag, m.created_by, m.created_at, m.updated_at,
            au.name AS created_by_name, au.role AS created_by_role,
            COALESCE(qc.saved_count, 0) AS saved_questions_count,
            COALESCE(ec.enrolled_count, 0) AS enrolled_count
     FROM mock_tests m
     LEFT JOIN admin_users au ON au.id = m.created_by
     LEFT JOIN (
       SELECT mock_test_id, COUNT(*) AS saved_count
       FROM mock_test_questions
       GROUP BY mock_test_id
     ) qc ON qc.mock_test_id = m.id
     LEFT JOIN (
       SELECT mock_test_id, COUNT(*) AS enrolled_count
       FROM mock_test_enrollments
       GROUP BY mock_test_id
     ) ec ON ec.mock_test_id = m.id
     ${whereClause}
     ORDER BY m.created_at DESC, m.id DESC`,
    params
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
  await ensureQuestionsTable();
  await ensureEnrollmentsTable();
  const pool = await getPool();
  const [testRows] = await pool.query<MockTestDbRow[]>(
    `SELECT m.id, m.slug, m.title, m.category_code, m.exam_name, m.total_questions,
            m.total_duration_minutes, m.total_marks, m.negative_marking, m.is_free,
            m.languages, m.participants, m.rating, m.tag, m.created_by, m.created_at, m.updated_at,
            au.name AS created_by_name, au.role AS created_by_role,
            (SELECT COUNT(*) FROM mock_test_questions q WHERE q.mock_test_id = m.id) AS saved_questions_count,
            (SELECT COUNT(*) FROM mock_test_enrollments e WHERE e.mock_test_id = m.id) AS enrolled_count
     FROM mock_tests m
     LEFT JOIN admin_users au ON au.id = m.created_by
     WHERE m.id = ?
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
