"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { toast } from "@/components/ToastProvider";
import { ExamCategory } from "@/types/exam";

export default function LoginPage() {
  // Mode: "signin" | "register" | "forgot"
  const [authMode, setAuthMode] = useState<"signin" | "register" | "forgot">("signin");

  // Forgot Password (7-Digit Email OTP) Fields
  const [forgotStep, setForgotStep] = useState<"email" | "otp" | "reset">("email");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [forgotShowPassword, setForgotShowPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [previewOtpHint, setPreviewOtpHint] = useState<string | null>(null);

  // Sign In Fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Student Registration Fields (Simple Basic Details)
  const [regFullName, setRegFullName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regTargetExam, setRegTargetExam] = useState("SSC CGL");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [regShowPassword, setRegShowPassword] = useState(false);

  // State Feedback
  const [isLoading, setIsLoading] = useState(false);
  const [examCategories, setExamCategories] = useState<ExamCategory[]>([]);

  // Fetch live active exam categories from MySQL database
  useEffect(() => {
    let isMounted = true;
    fetch("/api/exam-categories", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data?.success || !Array.isArray(data.categories)) return;
        setExamCategories(data.categories);
        if (data.categories.length > 0) {
          setRegTargetExam((prev) => {
            const exists = data.categories.some(
              (c: ExamCategory) => c.name === prev
            );
            return exists ? prev : data.categories[0].name;
          });
        }
      })
      .catch(() => {
        // fallback handled silently
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Background session verification (never blocks login form from rendering)
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);

    fetch("/api/student/me", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        clearTimeout(timer);
        if (!isMounted) return;
        if (data && data.authenticated) {
          window.location.replace("/login/dashboard");
        }
      })
      .catch(() => {
        clearTimeout(timer);
      });

    return () => {
      isMounted = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  // Resend cooldown countdown for 7-digit OTP
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  // Sign In Submission
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email.trim() || !email.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!password || password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch("/api/student/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        const err = data.error || "Authentication failed. Please check your credentials.";
        toast.error(err);
        setIsLoading(false);
        return;
      }

      toast.success("Sign in successful! Redirecting to dashboard...");

      try {
        localStorage.setItem("yet_student_name", data.user?.name || email.split("@")[0]);
        localStorage.setItem("yet_student_email", data.user?.email || email.trim().toLowerCase());
        if (data.user?.phone) localStorage.setItem("yet_student_phone", data.user.phone);
        if (data.user?.targetExam) localStorage.setItem("yet_student_target", data.user.targetExam);
      } catch {
        // safe fallback
      }

      setTimeout(() => {
        setIsLoading(false);
        window.location.replace("/login/dashboard");
      }, 350);
    } catch (err: unknown) {
      console.error("Sign in error:", err);
      toast.error("Authentication failed. Please check your credentials or database connection.");
      setIsLoading(false);
    }
  };

  // Registration Submission (Stores Data in MySQL Database)
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!regFullName.trim() || regFullName.trim().length < 2) {
      toast.error("Please enter your full name (minimum 2 characters).");
      return;
    }
    if (!regEmail.trim() || !regEmail.includes("@")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!regPhone.trim() || regPhone.trim().length < 10) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!regPassword || regPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (regPassword !== regConfirmPassword) {
      toast.error("Passwords do not match. Please re-enter.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch("/api/student/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regFullName.trim(),
          email: regEmail.trim().toLowerCase(),
          phone: regPhone.trim(),
          targetExam: regTargetExam,
          password: regPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        const err = data.error || "Registration failed. Please try again.";
        toast.error(err);
        setIsLoading(false);
        return;
      }

      try {
        localStorage.setItem("yet_student_name", data.user?.name || regFullName.trim());
        localStorage.setItem("yet_student_email", data.user?.email || regEmail.trim().toLowerCase());
        localStorage.setItem("yet_student_phone", data.user?.phone || regPhone.trim());
        localStorage.setItem("yet_student_target", data.user?.targetExam || regTargetExam);
      } catch {
        // safe fallback
      }

      toast.success(`Welcome, ${regFullName.trim()}! Account created successfully.`);

      setTimeout(() => {
        setIsLoading(false);
        window.location.replace("/login/dashboard");
      }, 400);
    } catch (err: unknown) {
      console.error("Registration submission error:", err);
      toast.error("Could not connect to server. Please try again.");
      setIsLoading(false);
    }
  };

  // Forgot Password Step 1: Send 7-digit OTP to Student Email
  const handleSendResetOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetEmail = forgotEmail.trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes("@")) {
      toast.error("Please enter your registered email address.");
      return;
    }

    setForgotLoading(true);
    try {
      const res = await fetch("/api/student/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (typeof data.retryAfterSeconds === "number") {
          setResendCooldown(data.retryAfterSeconds);
        }
        toast.error(data.error || "Could not send 7-digit OTP.");
        return;
      }

      setPreviewOtpHint(typeof data.previewOtp === "string" ? data.previewOtp : null);
      setResendCooldown(Number(data.cooldownSeconds) || 45);
      setForgotOtp("");
      setForgotStep("otp");
      toast.success(data.message || "7-digit OTP sent to your email.");
    } catch {
      toast.error("Could not connect to server. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  };

  // Forgot Password Step 2: Verify 7-digit OTP
  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = forgotOtp.replace(/\D/g, "");
    if (!/^\d{7}$/.test(cleanOtp)) {
      toast.error("Please enter the complete 7-digit numeric OTP.");
      return;
    }

    setForgotLoading(true);
    try {
      const res = await fetch("/api/student/verify-reset-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail.trim().toLowerCase(),
          otp: cleanOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Invalid 7-digit OTP.");
        return;
      }

      toast.success(data.message || "7-digit OTP verified!");
      setForgotStep("reset");
    } catch {
      toast.error("Could not verify OTP. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  };

  // Forgot Password Step 3: Set New Password
  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotNewPassword.length < 6) {
      toast.error("New password must be at least 6 characters long.");
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      toast.error("New password and confirm password do not match.");
      return;
    }

    setForgotLoading(true);
    try {
      const res = await fetch("/api/student/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail.trim().toLowerCase(),
          otp: forgotOtp.replace(/\D/g, ""),
          newPassword: forgotNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to reset password.");
        return;
      }

      toast.success(data.message || "Password reset successful!");
      setEmail(forgotEmail.trim().toLowerCase());
      setPassword("");
      setForgotOtp("");
      setForgotNewPassword("");
      setForgotConfirmPassword("");
      setPreviewOtpHint(null);
      setForgotStep("email");
      setAuthMode("signin");
    } catch {
      toast.error("Could not reset password. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  };

  const openForgotPasswordMode = () => {
    setForgotEmail(email.trim());
    setForgotOtp("");
    setForgotNewPassword("");
    setForgotConfirmPassword("");
    setPreviewOtpHint(null);
    setForgotStep("email");
    setAuthMode("forgot");
  };




  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row font-sans selection:bg-red-100 selection:text-red-800 bg-white">
      {/* =========================================================================
          LEFT / TOP BRAND PANEL
          - Uses the authentic brand colors of the site: red-600, red-700, and red-800
          - Desktop (lg:flex): 50% split screen with brand gradient, logo, pill & features.
          - Mobile (lg:hidden): Curved top hero banner matching image 1.
      ========================================================================== */}
      <div className="relative w-full lg:w-1/2 bg-gradient-to-br from-red-700 via-red-600 to-red-800 text-white flex flex-col justify-between overflow-hidden rounded-b-[36px] lg:rounded-b-none p-6 sm:p-10 lg:p-14 select-none shrink-0 shadow-lg lg:shadow-none">
        {/* Soft Ambient Radial Overlays */}
        <div className="absolute -top-16 -left-16 w-80 h-80 rounded-full bg-white/10 blur-3xl pointer-events-none"></div>
        <div className="absolute top-1/3 -right-20 w-96 h-96 rounded-full bg-red-400/20 blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-20 left-1/4 w-80 h-80 rounded-full bg-black/15 blur-2xl pointer-events-none"></div>

        {/* Geometric Motifs */}
        <div className="absolute top-12 right-12 w-48 h-48 rounded-full border border-white/15 pointer-events-none hidden lg:block"></div>
        <div className="absolute -bottom-12 left-8 w-64 h-64 rounded-full border border-white/15 pointer-events-none hidden lg:block"></div>

        {/* ----------------- Top Header ----------------- */}
        <div className="relative z-10">
          {/* Desktop Brand Header */}
          <div className="hidden lg:flex items-center gap-3">
            <Link href="/" className="inline-flex items-center gap-3 group">
              <div className="w-11 h-11 rounded-lg bg-white p-2 shadow-md flex items-center justify-center group-hover:scale-105 transition">
                <Image
                  src="/logo.png"
                  alt="Your Exams Test"
                  width={32}
                  height={32}
                  priority
                  className="w-7 h-7 object-contain"
                />
              </div>
              <div className="text-left">
                <div className="text-base font-black text-white tracking-wider leading-none">
                  YOUR EXAMS TEST
                </div>
                <div className="text-[10px] font-bold text-red-100 tracking-widest uppercase mt-1">
                  MOCK TEST &amp; CBT PORTAL
                </div>
              </div>
            </Link>
          </div>

          {/* Mobile Centered Brand Banner */}
          <div className="flex lg:hidden flex-col items-center text-center py-4">
            <Link href="/" className="inline-block group mb-3">
              <div className="w-16 h-16 rounded-2xl bg-white p-2.5 shadow-lg flex items-center justify-center mx-auto group-hover:scale-105 transition">
                <Image
                  src="/logo.png"
                  alt="Your Exams Test"
                  width={48}
                  height={48}
                  priority
                  className="w-10 h-10 object-contain"
                />
              </div>
            </Link>
            <h2 className="text-xl font-black text-white tracking-wider">
              YOUR EXAMS TEST
            </h2>
            <p className="text-[10px] font-bold text-red-100 tracking-widest uppercase mt-0.5">
              MOCK TEST &amp; CBT PORTAL
            </p>

            {/* Pill Badge on Mobile */}
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-900/60 border border-white/20 text-xs font-semibold text-white shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"></span>
              <span>Secure Access</span>
            </div>
          </div>
        </div>

        {/* ----------------- Desktop Hero & 4 Features ----------------- */}
        <div className="relative z-10 hidden lg:flex flex-col my-auto py-8">
          {/* Secure Access Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-900/40 border border-white/25 text-xs font-semibold text-white w-fit mb-5 shadow-xs backdrop-blur-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse"></span>
            <span>Secure Student Access</span>
          </div>

          {/* Heading */}
          <h1 className="text-3xl xl:text-4xl font-extrabold text-white tracking-tight leading-tight mb-3">
            Welcome to <br />
            <span className="text-white drop-shadow-xs">Your Exams Test Portal</span>
          </h1>

          <p className="text-sm text-red-100 leading-relaxed max-w-md mb-8">
            Centralized online examination portal for competitive mock tests, real-time All India Rank, and comprehensive performance analytics.
          </p>

          {/* 4 Feature Items */}
          <div className="space-y-4 max-w-md">
            {/* Feature 1 */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0 text-white shadow-xs">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
              </div>
              <span className="text-xs font-semibold text-white">
                Secure encrypted examination engine
              </span>
            </div>

            {/* Feature 2 */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0 text-white shadow-xs">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                  />
                </svg>
              </div>
              <span className="text-xs font-semibold text-white">
                Real-time All India Rank &amp; percentile
              </span>
            </div>

            {/* Feature 3 */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0 text-white shadow-xs">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
                  />
                </svg>
              </div>
              <span className="text-xs font-semibold text-white">
                Instant bilingual solutions &amp; detailed analysis
              </span>
            </div>

            {/* Feature 4 */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0 text-white shadow-xs">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                  />
                </svg>
              </div>
              <span className="text-xs font-semibold text-white">
                Curated test series for SSC, Railway &amp; Banking
              </span>
            </div>
          </div>
        </div>

        {/* ----------------- Desktop Footer Copyright ----------------- */}
        <div className="relative z-10 hidden lg:block text-xs text-red-100/70 pt-6">
          © 2026 Your Exams Test. All rights reserved.
        </div>
      </div>

      {/* =========================================================================
          RIGHT / BOTTOM FORM PANEL
          - Clean white background, Student Sign In & Registration with Simple Basic Details
      ========================================================================== */}
      <div className="w-full lg:w-1/2 bg-white flex flex-col justify-between items-center px-6 sm:px-12 lg:px-16 py-8 sm:py-12">
        <div className="w-full max-w-[440px] my-auto">
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
              {authMode === "signin"
                ? "Sign in to your account"
                : authMode === "register"
                  ? "Student Registration"
                  : "Reset Password"}
            </h1>
            <p className="text-sm text-gray-500 mt-1.5">
              {authMode === "signin"
                ? "Enter your credentials to access your mock tests and reports"
                : authMode === "register"
                  ? "Fill in your basic details to start practicing free mock tests"
                  : forgotStep === "email"
                    ? "Enter your registered email to receive a 7-digit verification OTP"
                    : forgotStep === "otp"
                      ? `Enter the 7-digit OTP sent to ${forgotEmail}`
                      : "Create a strong new password for your student account"}
            </p>
          </div>

          {/* =========================================================================
              MODE 1: SIGN IN FORM
          ========================================================================== */}
          {authMode === "signin" && (
            <form onSubmit={handleSignIn} className="space-y-4">
              {/* Email Address */}
              <div className="space-y-1.5">
                <label className="text-sm font-bold text-gray-800 block">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3.5 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                />
              </div>

              {/* Password Field */}
              <div className="space-y-1.5">
                <label className="text-sm font-bold text-gray-800 block">
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg pl-3.5 pr-11 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 text-gray-400 hover:text-gray-600 cursor-pointer p-0.5"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.8}
                          d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                        />
                      </svg>
                    ) : (
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.8}
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.8}
                          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                        />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Remember me & Forgot password row */}
              <div className="flex items-center justify-between pt-1 text-sm">
                <label className="flex items-center gap-2 cursor-pointer select-none text-gray-700 font-medium">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-600 cursor-pointer accent-red-600"
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={openForgotPasswordMode}
                  className="font-bold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              {/* Primary Sign In Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 mt-4 text-sm disabled:opacity-70"
              >
                {isLoading ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <span>Sign In</span>
                )}
              </button>

              {/* Quick switch to register */}
              <div className="pt-2 text-center text-xs text-slate-500">
                <span>Don&apos;t have an account? </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("register");
                  }}
                  className="font-bold text-red-600 hover:underline cursor-pointer ml-1"
                >
                  Register here for free
                </button>
              </div>
            </form>
          )}

          {/* =========================================================================
              MODE 2: STUDENT REGISTRATION FORM (SIMPLE BASIC DETAILS)
          ========================================================================== */}
          {authMode === "register" && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              {/* Full Name */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-800 block">
                  Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder="e.g. Pooja Sharma"
                  className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3.5 py-2.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                />
              </div>

              {/* Email Address */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-800 block">
                  Email Address <span className="text-red-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="e.g. pooja.sharma@gmail.com"
                  className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3.5 py-2.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                />
              </div>

              {/* Mobile Number & Target Exam Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Mobile Number */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 block">
                    Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-bold text-slate-500 select-none">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value.replace(/\D/g, ""))}
                      placeholder="9876543210"
                      className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg pl-11 pr-3 py-2.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                    />
                  </div>
                </div>

                {/* Target Exam */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 block">
                    Target Exam <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={regTargetExam}
                    onChange={(e) => setRegTargetExam(e.target.value)}
                    className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3 py-2.5 text-xs text-gray-900 outline-none transition font-medium cursor-pointer"
                  >
                    {examCategories.length === 0 ? (
                      <option value="SSC CGL">Loading Exam Categories...</option>
                    ) : (
                      examCategories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name}{cat.targetExams ? ` (${cat.targetExams})` : ""}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* Password & Confirm Password Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Password */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 block">
                    Create Password <span className="text-red-600">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={regShowPassword ? "text" : "password"}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg pl-3 pr-9 py-2.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setRegShowPassword(!regShowPassword)}
                      className="absolute right-2.5 text-gray-400 hover:text-gray-600 cursor-pointer p-0.5"
                      title={regShowPassword ? "Hide" : "Show"}
                    >
                      {regShowPassword ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-800 block">
                    Confirm Password <span className="text-red-600">*</span>
                  </label>
                  <input
                    type={regShowPassword ? "text" : "password"}
                    required
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3 py-2.5 text-xs text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                  />
                </div>
              </div>

              {/* Terms Checkbox */}
              <div className="pt-1">
                <label className="flex items-start gap-2 cursor-pointer select-none text-[11px] text-gray-600 leading-tight">
                  <input
                    type="checkbox"
                    defaultChecked
                    required
                    className="w-3.5 h-3.5 rounded border-gray-300 text-red-600 focus:ring-red-600 cursor-pointer accent-red-600 mt-0.5"
                  />
                  <span>
                    I agree to the test portal rules, honor code, and honest attempt guidelines.
                  </span>
                </label>
              </div>

              {/* Submit Registration Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 mt-3 text-sm disabled:opacity-70"
              >
                {isLoading ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <span>Register &amp; Create Free Account</span>
                )}
              </button>

              {/* Quick switch to Sign In */}
              <div className="pt-2 text-center text-xs text-slate-500">
                <span>Already registered? </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signin");
                  }}
                  className="font-bold text-red-600 hover:underline cursor-pointer ml-1"
                >
                  Sign In here
                </button>
              </div>
            </form>
          )}

          {/* =========================================================================
              MODE 3: FORGOT PASSWORD (7-DIGIT EMAIL OTP FLOW)
          ========================================================================== */}
          {authMode === "forgot" && (
            <div className="space-y-4">
              {/* Step Indicator */}
              <div className="grid grid-cols-3 gap-2 text-[11px] font-bold">
                {[
                  { id: "email", label: "1. Email" },
                  { id: "otp", label: "2. 7-Digit OTP" },
                  { id: "reset", label: "3. New Password" },
                ].map((s, idx) => {
                  const activeIdx = forgotStep === "email" ? 0 : forgotStep === "otp" ? 1 : 2;
                  const isDone = idx < activeIdx;
                  const isCurrent = idx === activeIdx;
                  return (
                    <div
                      key={s.id}
                      className={`py-1.5 px-2 rounded-md text-center border ${
                        isCurrent
                          ? "bg-red-50 border-red-300 text-red-700"
                          : isDone
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : "bg-slate-50 border-slate-200 text-slate-400"
                      }`}
                    >
                      {s.label}
                    </div>
                  );
                })}
              </div>

              {forgotStep === "email" && (
                <form onSubmit={handleSendResetOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-gray-800 block">
                      Registered Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3.5 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-70"
                  >
                    {forgotLoading ? (
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    ) : (
                      <span>Send 7-Digit OTP</span>
                    )}
                  </button>
                </form>
              )}

              {forgotStep === "otp" && (
                <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                  {previewOtpHint && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                      <div className="font-bold">Local Dev Email Preview (No SMTP Configured)</div>
                      <div>
                        Your 7-digit OTP is:{" "}
                        <strong className="font-mono text-sm tracking-widest text-red-700">
                          {previewOtpHint}
                        </strong>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-bold text-gray-800 block">
                        Enter 7-Digit Email OTP
                      </label>
                      <span className="text-[11px] font-mono font-bold text-gray-500">
                        {forgotOtp.length}/7 digits
                      </span>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={7}
                      required
                      value={forgotOtp}
                      onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, "").slice(0, 7))}
                      placeholder="•••••••"
                      className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-4 py-3 text-center text-xl tracking-[0.45em] font-mono font-black text-gray-900 placeholder:text-gray-300 outline-none transition"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={forgotLoading || forgotOtp.length !== 7}
                    className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-60"
                  >
                    {forgotLoading ? (
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    ) : (
                      <span>Verify 7-Digit OTP</span>
                    )}
                  </button>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={() => setForgotStep("email")}
                      className="font-semibold text-gray-500 hover:text-gray-800 cursor-pointer"
                    >
                      ← Change Email
                    </button>
                    <button
                      type="button"
                      disabled={forgotLoading || resendCooldown > 0}
                      onClick={() => void handleSendResetOtp()}
                      className="font-bold text-red-600 hover:underline disabled:text-gray-400 disabled:no-underline cursor-pointer"
                    >
                      {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : "Resend 7-Digit OTP"}
                    </button>
                  </div>
                </form>
              )}

              {forgotStep === "reset" && (
                <form onSubmit={handleCompletePasswordReset} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-gray-800 block">
                      New Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type={forgotShowPassword ? "text" : "password"}
                        required
                        value={forgotNewPassword}
                        onChange={(e) => setForgotNewPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg pl-3.5 pr-11 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setForgotShowPassword((prev) => !prev)}
                        className="absolute right-3.5 text-gray-400 hover:text-gray-600 cursor-pointer p-0.5"
                        title={forgotShowPassword ? "Hide password" : "Show password"}
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d={
                              forgotShowPassword
                                ? "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                                : "M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                            }
                          />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-gray-800 block">
                      Confirm New Password
                    </label>
                    <input
                      type={forgotShowPassword ? "text" : "password"}
                      required
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3.5 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-70"
                  >
                    {forgotLoading ? (
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    ) : (
                      <span>Reset Password &amp; Sign In</span>
                    )}
                  </button>
                </form>
              )}

              <div className="pt-2 text-center text-xs text-slate-500">
                <span>Remembered your password? </span>
                <button
                  type="button"
                  onClick={() => setAuthMode("signin")}
                  className="font-bold text-red-600 hover:underline cursor-pointer ml-1"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Form Bottom Copyright & Nav */}
        <div className="text-center text-xs text-gray-400 mt-8 pt-4 space-y-2">
          <div className="flex items-center justify-center">
            <Link href="/" className="font-bold text-gray-500 hover:text-red-600 transition flex items-center gap-1">
              <span>← Back to Home</span>
            </Link>
          </div>
          <div>© 2026 Your Exams Test. All rights reserved.</div>
        </div>
      </div>
    </div>
  );
}
