import { NextRequest, NextResponse } from "next/server";
import {
  sendStudentRegistrationOtp,
  validateRegistrationFields,
} from "@/lib/studentRegistration";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const validation = validateRegistrationFields(body);
    if (!validation.ok) {
      return validation.response;
    }

    return await sendStudentRegistrationOtp(validation.data);
  } catch (error: unknown) {
    console.error("Student send-register-otp error:", error);
    const errorMsg = error instanceof Error ? error.message : "Failed to send verification OTP.";
    return NextResponse.json(
      { success: false, error: `Could not send verification OTP: ${errorMsg}` },
      { status: 500 }
    );
  }
}
