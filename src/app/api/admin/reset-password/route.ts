import { NextRequest, NextResponse } from "next/server";
import { handleScopedResetPassword } from "@/lib/studentOtpReset";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    return await handleScopedResetPassword(
      "admin",
      body?.email,
      body?.otp,
      body?.newPassword
    );
  } catch (error: unknown) {
    console.error("POST /api/admin/reset-password error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to reset admin password. Please try again." },
      { status: 500 }
    );
  }
}
