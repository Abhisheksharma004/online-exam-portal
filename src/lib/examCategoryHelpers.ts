import mysql from "mysql2/promise";
import { getPool } from "@/lib/db";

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
  target_exam: string;
  student_count: number;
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
  studentCounts: StudentTargetRow[]
): number {
  const codeLower = category.code.trim().toLowerCase();
  const nameLower = category.name.trim().toLowerCase();
  const targets = category.target_exams
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  let count = 0;
  for (const row of studentCounts) {
    const exam = (row.target_exam || "").trim().toLowerCase();
    if (!exam) continue;

    const matchesCode = Boolean(codeLower) && (exam.includes(codeLower) || codeLower.includes(exam));
    const matchesName = Boolean(nameLower) && (exam.includes(nameLower) || nameLower.includes(exam));
    const matchesTarget = targets.some((t) => exam.includes(t) || t.includes(exam));

    if (matchesCode || matchesName || matchesTarget) {
      count += Number(row.student_count) || 0;
    }
  }
  return count;
}

export function serializeCategoryRow(
  row: CategoryDbRow,
  studentCounts: StudentTargetRow[]
): SerializedExamCategory {
  return {
    id: Number(row.id),
    name: String(row.name),
    code: String(row.code),
    targetExams: String(row.target_exams || ""),
    displayCount: String(row.display_count || "0+ Tests"),
    isActive: Boolean(row.is_active),
    studentCount: countMatchingStudents(row, studentCounts),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function getStudentCountsByTarget(): Promise<{
  rows: StudentTargetRow[];
  totalStudents: number;
}> {
  const pool = await getPool();
  const [rows] = await pool.query<StudentTargetRow[]>(
    "SELECT target_exam, COUNT(*) AS student_count FROM students GROUP BY target_exam"
  );
  const totalStudents = rows.reduce(
    (sum, row) => sum + (Number(row.student_count) || 0),
    0
  );
  return { rows, totalStudents };
}
