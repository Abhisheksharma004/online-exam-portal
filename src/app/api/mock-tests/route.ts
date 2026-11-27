import { NextResponse } from "next/server";
import { ensureMockTestsTables } from "@/lib/db";
import { fetchAllMockTestsFromDb } from "@/lib/mockTestHelpers";

export async function GET() {
  try {
    await ensureMockTestsTables();
    const tests = await fetchAllMockTestsFromDb();

    return NextResponse.json(
      { success: true, tests },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("GET /api/mock-tests error:", error);
    return NextResponse.json(
      { success: false, tests: [], error: "Failed to fetch mock tests." },
      { status: 500 }
    );
  }
}
