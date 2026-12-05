import { NextRequest, NextResponse } from "next/server";
import { validateScopedResetOtp } from "@/lib/studentOtpReset";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const result = await validateScopedResetOtp("admin", body?.email, body?.otp);

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: "7-digit OTP verified. You can now set your new admin password.",
    });
  } catch (error: unknown) {
    console.error("POST /api/admin/verify-reset-otp error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to verify admin OTP. Please try again." },
      { status: 500 }
    );
  }
}
