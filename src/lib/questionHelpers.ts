import mysql from "mysql2/promise";
import { getPool } from "@/lib/db";
export {
  computePerQuestionMarks,
  parseNegativeMarksValue,
} from "@/lib/questionScoring";

export interface QuestionRecord {
  id: number;
  slotIndex: number;
  categoryCode: string;
  mockTestId: number;
  mockTestTitle: string;
  sectionName: string;
  languages: string[];
  questionEn: string;
  questionHi: string;
  optionsEn: string[];
  optionsHi: string[];
  correctOption: number;
  marks: number;
  negativeMarks: number;
  explanation: string;
  createdByName?: string | null;
  createdByRole?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface QuestionDbRow extends mysql.RowDataPacket {
  id: number;
  mock_test_id: number;
  category_code: string;
  section_name: string;
  slot_index: number;
  question_text: string;
  options_json: string;
  correct_option: number;
  marks: number | string;
  negative_marks: number | string;
  languages: string;
  explanation?: string | null;
  created_by?: number | null;
  created_by_name?: string | null;
  created_by_role?: string | null;
  mock_test_title: string;
  created_at: Date | string;
  updated_at: Date | string;
}

export function serializeQuestionRow(row: QuestionDbRow): QuestionRecord {
  let parsedOptions: string[] = [];
  try {
    const raw = JSON.parse(String(row.options_json || "[]")) as unknown;
    if (Array.isArray(raw)) {
      parsedOptions = raw.map((o) => String(o ?? ""));
    }
  } catch {
    parsedOptions = [];
  }

  while (parsedOptions.length < 4) parsedOptions.push("");

  const languages = String(row.languages || "English,Hindi")
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean);

  return {
    id: Number(row.id),
    slotIndex: Number(row.slot_index) || 0,
    categoryCode: String(row.category_code),
    mockTestId: Number(row.mock_test_id),
    mockTestTitle: String(row.mock_test_title || ""),
    sectionName: String(row.section_name),
    languages: languages.length > 0 ? languages : ["English", "Hindi"],
    questionEn: String(row.question_text || ""),
    questionHi: "",
    optionsEn: parsedOptions,
    optionsHi: parsedOptions.map(() => ""),
    correctOption: Math.min(Math.max(Number(row.correct_option) || 0, 0), parsedOptions.length - 1),
    marks: Number(row.marks) || 0,
    negativeMarks: Number(row.negative_marks) || 0,
    explanation: String(row.explanation || ""),
    createdByName: row.created_by_name ? String(row.created_by_name) : null,
    createdByRole: row.created_by_role ? String(row.created_by_role) : null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  };
}

export async function fetchAllQuestionsFromDb(
  mockTestId?: number,
  createdByAdminId?: number
): Promise<QuestionRecord[]> {
  const pool = await getPool();
  const params: number[] = [];
  const conditions: string[] = [];

  if (mockTestId !== undefined && Number.isInteger(mockTestId) && mockTestId > 0) {
    conditions.push("q.mock_test_id = ?");
    params.push(mockTestId);
  }
  if (
    createdByAdminId !== undefined &&
    Number.isInteger(createdByAdminId) &&
    createdByAdminId > 0
  ) {
    conditions.push("(q.created_by = ? OR m.created_by = ?)");
    params.push(createdByAdminId, createdByAdminId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const [rows] = await pool.query<QuestionDbRow[]>(
    `SELECT q.id, q.mock_test_id, q.category_code, q.section_name, q.slot_index,
            q.question_text, q.options_json, q.correct_option, q.marks, q.negative_marks,
            q.languages, q.explanation, q.created_by, q.created_at, q.updated_at,
            m.title AS mock_test_title,
            au.name AS created_by_name, au.role AS created_by_role
     FROM mock_test_questions q
     INNER JOIN mock_tests m ON q.mock_test_id = m.id
     LEFT JOIN admin_users au ON au.id = COALESCE(q.created_by, m.created_by)
     ${whereClause}
     ORDER BY q.mock_test_id DESC, q.id ASC`,
    params
  );

  return rows.map(serializeQuestionRow);
}
