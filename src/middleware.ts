import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const studentSession = request.cookies.get("yet_student_session");
  const hasStudentSession = Boolean(
    studentSession && studentSession.value && studentSession.value.trim().length > 10
  );

  const adminSession = request.cookies.get("yet_admin_session");
  const hasAdminSession = Boolean(
    adminSession && adminSession.value && adminSession.value.trim().length > 10
  );

  // 1. Student Dashboard: Protect from unauthenticated access
  if (pathname.startsWith("/login/dashboard")) {
    if (!hasStudentSession) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  // 2. Student Login & Register: If already authenticated, redirect to dashboard
  if (pathname === "/login" || pathname === "/register") {
    if (hasStudentSession) {
      return NextResponse.redirect(new URL("/login/dashboard", request.url));
    }
  }

  // 3. Admin Dashboard: Protect from unauthenticated access
  if (pathname.startsWith("/admin/dashboard")) {
    if (!hasAdminSession) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
  }

  // 4. Admin Login: If already authenticated, redirect to admin dashboard
  if (pathname === "/admin") {
    if (hasAdminSession) {
      return NextResponse.redirect(new URL("/admin/dashboard", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/register",
    "/login/dashboard/:path*",
    "/admin",
    "/admin/dashboard/:path*",
  ],
};
