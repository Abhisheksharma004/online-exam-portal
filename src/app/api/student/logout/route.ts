import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function POST() {
  const cookieStore = await cookies();

  // 1. Clear via cookieStore with root path
  cookieStore.set("yet_student_session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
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
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}
