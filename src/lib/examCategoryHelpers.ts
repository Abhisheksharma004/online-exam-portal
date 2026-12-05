import mysql from "mysql2/promise";
import { ensureEnrollmentsTable, getPool } from "@/lib/db";

export interface CategoryDbRow extends mysql.RowDataPacket {
  id: number;
  name: string;
  code: string;
  target_exams: string;
  display_count: string;
  is_active: number | boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

interface StudentTargetRow extends mysql.RowDataPacket {
  id: number;
  target_exam: string;
}

interface CategoryEnrollmentRow extends mysql.RowDataPacket {
  student_id: number;
  cat_code: string;
}

export interface StudentCountContext {
  students: StudentTargetRow[];
  enrolledByCatCode: Map<string, Set<number>>;
}

export interface SerializedExamCategory {
  id: number;
  name: string;
  code: string;
  targetExams: string;
  displayCount: string;
  isActive: boolean;
  studentCount: number;
  createdAt: string;
  updatedAt: string;
}

function countMatchingStudents(
  category: CategoryDbRow,
  ctx: StudentCountContext
): number {
  const codeLower = category.code.trim().toLowerCase();
  const nameLower = category.name.trim().toLowerCase();
  const targets = category.target_exams
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  const matchedIds = new Set<number>();

  // 1. Students enrolled in mock tests belonging to this category code
  const enrolledSet = ctx.enrolledByCatCode.get(codeLower);
  if (enrolledSet) {
    for (const sid of enrolledSet) {
      matchedIds.add(sid);
    }
  }

  // 2. Students whose target_exam matches this category
  for (const row of ctx.students) {
    const exam = (row.target_exam || "").trim().toLowerCase();
    if (!exam) continue;

    const matchesCode = Boolean(codeLower) && (exam.includes(codeLower) || codeLower.includes(exam));
    const matchesName = Boolean(nameLower) && (exam.includes(nameLower) || nameLower.includes(exam));
    const matchesTarget = targets.some((t) => exam.includes(t) || t.includes(exam));

    if (matchesCode || matchesName || matchesTarget) {
      matchedIds.add(Number(row.id));
    }
  }

  return matchedIds.size;
}

export function serializeCategoryRow(
  row: CategoryDbRow,
  ctx: StudentCountContext
): SerializedExamCategory {
  return {
    id: Number(row.id),
    name: String(row.name),
    code: String(row.code),
    targetExams: String(row.target_exams || ""),
    displayCount: String(row.display_count || "0+ Tests"),
    isActive: Boolean(row.is_active),
    studentCount: countMatchingStudents(row, ctx),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function getStudentCountsByTarget(): Promise<{
  rows: StudentCountContext;
  totalStudents: number;
}> {
  await ensureEnrollmentsTable();
  const pool = await getPool();

  const [students] = await pool.query<StudentTargetRow[]>(
    "SELECT id, target_exam FROM students"
  );
  const [enrollmentRows] = await pool.query<CategoryEnrollmentRow[]>(
    `SELECT e.student_id, LOWER(m.category_code) AS cat_code
     FROM mock_test_enrollments e
     INNER JOIN mock_tests m ON m.id = e.mock_test_id`
  );

  const enrolledByCatCode = new Map<string, Set<number>>();
  for (const row of enrollmentRows) {
    const code = (row.cat_code || "").trim().toLowerCase();
    if (!code) continue;
    let set = enrolledByCatCode.get(code);
    if (!set) {
      set = new Set<number>();
      enrolledByCatCode.set(code, set);
    }
    set.add(Number(row.student_id));
  }

  return {
    rows: { students, enrolledByCatCode },
    totalStudents: students.length,
  };
}
