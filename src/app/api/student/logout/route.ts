import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isHttpsRequest } from "@/lib/adminAuth";

export async function POST(request: NextRequest) {
  const isHttps = isHttpsRequest(request);
  const cookieStore = await cookies();

  // 1. Clear via cookieStore with root path
  cookieStore.set("yet_student_session", "", {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
  cookieStore.delete({
    name: "yet_student_session",
    path: "/",
  });

  // 2. Also ensure response headers explicitly clear the cookie for all browsers
  const response = NextResponse.json({
    success: true,
    message: "Student logged out successfully.",
  });

  response.cookies.set("yet_student_session", "", {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}
