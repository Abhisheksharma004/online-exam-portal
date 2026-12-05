"use client";

import React, { useEffect, useState } from "react";
import { toast } from "@/components/ToastProvider";

interface EmailOtpResetFormProps {
  apiPrefix: "/api/student" | "/api/admin";
  initialEmail?: string;
  onStepChange?: (step: "email" | "otp" | "reset", currentEmail: string) => void;
  onBackToSignIn: () => void;
  onResetSuccess: (resetEmail: string) => void;
}

export default function EmailOtpResetForm({
  apiPrefix,
  initialEmail = "",
  onStepChange,
  onBackToSignIn,
  onResetSuccess,
}: EmailOtpResetFormProps) {
  const [step, setStep] = useState<"email" | "otp" | "reset">("email");
  const [resetEmail, setResetEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [previewOtpHint, setPreviewOtpHint] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  const updateStep = (nextStep: "email" | "otp" | "reset", emailVal = resetEmail) => {
    setStep(nextStep);
    onStepChange?.(nextStep, emailVal.trim());
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetEmail = resetEmail.trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes("@")) {
      toast.error("Please enter your registered email address.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${apiPrefix}/forgot-password`, {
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
      setOtp("");
      updateStep("otp", targetEmail);
      toast.success(data.message || "7-digit OTP sent to your email.");
    } catch {
      toast.error("Could not connect to server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, "");
    if (!/^\d{7}$/.test(cleanOtp)) {
      toast.error("Please enter the complete 7-digit numeric OTP.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${apiPrefix}/verify-reset-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: resetEmail.trim().toLowerCase(),
          otp: cleanOtp,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Invalid 7-digit OTP.");
        return;
      }

      toast.success(data.message || "7-digit OTP verified!");
      updateStep("reset");
    } catch {
      toast.error("Could not verify OTP. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirm password do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanEmail = resetEmail.trim().toLowerCase();
      const res = await fetch(`${apiPrefix}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          otp: otp.replace(/\D/g, ""),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to reset password.");
        return;
      }

      toast.success(data.message || "Password reset successful!");
      onResetSuccess(cleanEmail);
    } catch {
      toast.error("Could not reset password. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Step Indicator */}
      <div className="grid grid-cols-3 gap-2 text-[11px] font-bold">
        {[
          { id: "email", label: "1. Email" },
          { id: "otp", label: "2. 7-Digit OTP" },
          { id: "reset", label: "3. New Password" },
        ].map((s, idx) => {
          const activeIdx = step === "email" ? 0 : step === "otp" ? 1 : 2;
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

      {step === "email" && (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-bold text-gray-800 block">
              Registered Email Address
            </label>
            <input
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="Enter your registered email"
              className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3.5 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-70"
          >
            {isSubmitting ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              <span>Send 7-Digit OTP</span>
            )}
          </button>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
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
                {otp.length}/7 digits
              </span>
            </div>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 7))}
              placeholder="•••••••"
              className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-4 py-3 text-center text-xl tracking-[0.45em] font-mono font-black text-gray-900 placeholder:text-gray-300 outline-none transition"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || otp.length !== 7}
            className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-60"
          >
            {isSubmitting ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              <span>Verify 7-Digit OTP</span>
            )}
          </button>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => updateStep("email")}
              className="font-semibold text-gray-500 hover:text-gray-800 cursor-pointer"
            >
              ← Change Email
            </button>
            <button
              type="button"
              disabled={isSubmitting || resendCooldown > 0}
              onClick={() => void handleSendOtp()}
              className="font-bold text-red-600 hover:underline disabled:text-gray-400 disabled:no-underline cursor-pointer"
            >
              {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : "Resend 7-Digit OTP"}
            </button>
          </div>
        </form>
      )}

      {step === "reset" && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-bold text-gray-800 block">
              New Password
            </label>
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg pl-3.5 pr-11 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3.5 text-gray-400 hover:text-gray-600 cursor-pointer p-0.5"
                title={showPassword ? "Hide password" : "Show password"}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d={
                      showPassword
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
              type={showPassword ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full bg-white border border-gray-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3.5 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition font-medium"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 bg-red-600 hover:bg-red-700 active:scale-[0.99] text-white font-bold rounded-lg transition shadow-md shadow-red-600/25 cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-70"
          >
            {isSubmitting ? (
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
          onClick={onBackToSignIn}
          className="font-bold text-red-600 hover:underline cursor-pointer ml-1"
        >
          Back to Sign In
        </button>
      </div>
    </div>
  );
}
