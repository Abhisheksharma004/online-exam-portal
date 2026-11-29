import { NextRequest } from "next/server";
import mysql from "mysql2/promise";
import { getPool, initDb } from "@/lib/db";

export interface AuthenticatedStudent {
  id: number;
  name: string;
  email: string;
  phone: string;
  targetExam: string;
}

interface StudentRow extends mysql.RowDataPacket {
  id: number;
  name: string;
  email: string;
  phone: string;
  target_exam: string;
}

export async function verifyStudentSession(
  request: NextRequest
): Promise<AuthenticatedStudent | null> {
  try {
    const sessionCookie = request.cookies.get("yet_student_session");
    if (!sessionCookie?.value) return null;

    const decoded = Buffer.from(sessionCookie.value, "base64url").toString("utf-8");
    const tokenData = JSON.parse(decoded) as { studentId?: number; email?: string };
    if (!tokenData || (!tokenData.studentId && !tokenData.email)) {
      return null;
    }

    await initDb();
    const pool = await getPool();

    const query = tokenData.studentId
      ? "SELECT id, name, email, phone, target_exam FROM students WHERE id = ? LIMIT 1"
      : "SELECT id, name, email, phone, target_exam FROM students WHERE LOWER(email) = ? LIMIT 1";
    const param = tokenData.studentId
      ? tokenData.studentId
      : String(tokenData.email).toLowerCase();

    const [rows] = await pool.query<StudentRow[]>(query, [param]);
    if (!rows || rows.length === 0) return null;

    const s = rows[0];
    return {
      id: Number(s.id),
      name: String(s.name),
      email: String(s.email),
      phone: String(s.phone || ""),
      targetExam: String(s.target_exam || ""),
    };
  } catch {
    return null;
  }
}
