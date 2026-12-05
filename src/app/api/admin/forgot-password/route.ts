import { NextRequest, NextResponse } from "next/server";
import { handleScopedForgotPassword } from "@/lib/studentOtpReset";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    return await handleScopedForgotPassword("admin", body?.email);
  } catch (error: unknown) {
    console.error("POST /api/admin/forgot-password error:", error);
    return NextResponse.json(
      { success: false, error: "Could not send admin password reset OTP. Please try again." },
      { status: 500 }
    );
  }
}
