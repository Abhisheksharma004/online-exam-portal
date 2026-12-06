"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAdmin } from "@/context/AdminContext";
import { getAdminRoleMeta, getDataScopeMeta } from "@/lib/adminRbac";
import { toast } from "@/components/ToastProvider";

export interface AdminHeaderProps {
  adminUser: {
    name: string;
    email: string;
    role: string;
    dataScope?: string;
  };
  isSidebarOpen: boolean;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCollapsed: boolean;
  setIsCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  onLogout: () => void;
}

export default function AdminHeader({
  adminUser,
  isSidebarOpen,
  setIsSidebarOpen,
  isCollapsed,
  setIsCollapsed,
  onLogout,
}: AdminHeaderProps) {
  const {
    testsList,
    totalDbStudents,
    totalEnrollmentRecords,
    adminAttempts,
    setActiveSection,
  } = useAdmin();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isUpdatingPw, setIsUpdatingPw] = useState(false);

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    setIsUpdatingPw(true);
    try {
      const res = await fetch("/api/admin/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update password.");
      }
      toast.success(data.message || "Password updated.");
      setPwModalOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setIsUpdatingPw(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotificationsOpen(false);
        setAdminMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const nameParts = adminUser.name.trim().split(/\s+/).filter(Boolean);
  const adminInitials =
    nameParts.length >= 2
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
      : (adminUser.name.trim().slice(0, 2) || "AD").toUpperCase();
  const adminFirstName = nameParts[0] || "Admin";
  const roleMeta = getAdminRoleMeta(adminUser.role);
  const scopeMeta = getDataScopeMeta(adminUser.dataScope, roleMeta.value);
  const roleSubtitle =
    roleMeta.value === "super_admin"
      ? roleMeta.label
      : `${roleMeta.label} • ${scopeMeta.shortLabel}`;

  const incompleteTests = testsList.filter(
    (t) => (t.savedQuestionsCount || 0) < (t.questions || 0)
  );
  const latestTest = testsList[0] || null;
  const latestAttempt = adminAttempts[0] || null;
  const alertsCount =
    (incompleteTests.length > 0 ? 1 : 0) +
    (latestAttempt ? 1 : 0) +
    (latestTest ? 1 : 0);

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
      {(notificationsOpen || adminMenuOpen) && (
        <div
          onClick={() => {
            setNotificationsOpen(false);
            setAdminMenuOpen(false);
          }}
          className="fixed inset-0 z-40"
          aria-hidden="true"
        />
      )}

      <div className="w-full px-3 sm:px-6">
        <div className="flex items-center justify-between gap-2 h-16">
          {/* Left: Mobile Drawer Toggle, Brand & Desktop Collapse */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Mobile Hamburger Drawer Toggle */}
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen(false);
                setAdminMenuOpen(false);
                setIsSidebarOpen(!isSidebarOpen);
              }}
              className="lg:hidden w-9 h-9 rounded-full text-slate-600 hover:text-red-600 hover:bg-red-50/50 border border-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition"
              aria-label="Toggle Navigation Drawer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Brand Logo Link */}
            <Link
              href="/admin/dashboard"
              onClick={() => setActiveSection("overview")}
              className="flex items-center gap-2 sm:gap-2.5 group min-w-0"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-red-600 to-red-800 p-1.5 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform shrink-0">
                <Image
                  src="/logo.png"
                  alt="Your Exams Test Logo"
                  width={28}
                  height={28}
                  priority
                  className="w-4 h-4 sm:w-5 sm:h-5 object-contain brightness-0 invert"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <div className="text-xs sm:text-base font-black tracking-tight text-slate-900 leading-none truncate">
                  YOUR EXAMS TEST
                </div>
                <div className="text-[9px] sm:text-[10px] font-bold text-red-600 tracking-wider uppercase mt-0.5 sm:mt-1 truncate">
                  Admin Control Center
                </div>
              </div>
            </Link>

            {/* Vertical Divider */}
            <div className="h-6 w-px bg-slate-200 hidden lg:block mx-1"></div>

            {/* Desktop Sidebar Collapse Toggle */}
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="hidden lg:flex w-9 h-9 items-center justify-center rounded-full bg-white text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 border border-slate-200 transition cursor-pointer"
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              aria-label="Toggle Sidebar Collapse"
            >
              <svg
                className={`w-4 h-4 transition-transform duration-200 ${isCollapsed ? "rotate-180" : ""}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
              </svg>
            </button>
          </div>

          {/* Center: Live MySQL Status Pill */}
          <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-50/70 border border-red-200 text-xs font-semibold text-red-800">
            <span className="font-bold">{testsList.length} Mock Tests</span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-700 font-semibold">
              {totalDbStudents} Aspirants &bull; {totalEnrollmentRecords} Enrollments
            </span>
          </div>

          {/* Right: Quick Actions & Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Notifications Dropdown Toggle */}
            <div className="relative z-50">
              <button
                type="button"
                onClick={() => {
                  setAdminMenuOpen(false);
                  setNotificationsOpen((prev) => !prev);
                }}
                aria-expanded={notificationsOpen}
                aria-label="View Platform Alerts"
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center transition cursor-pointer relative ${
                  notificationsOpen
                    ? "border-red-300 bg-red-50/70 ring-2 ring-red-100 text-red-600"
                    : "border-slate-200 bg-white hover:border-red-200 hover:bg-red-50/50 text-slate-600 hover:text-red-600"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {alertsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 w-2 h-2 rounded-full bg-red-600 ring-2 ring-white"></span>
                )}
              </button>

              {notificationsOpen && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 w-auto sm:w-80 bg-white border border-slate-200 rounded-xl shadow-xl py-2.5 px-3.5 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-900 uppercase">
                      Live Portal Alerts ({alertsCount})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] text-red-600 font-semibold hover:underline cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="py-2 space-y-2">
                    {incompleteTests.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          setActiveSection("questions");
                        }}
                        className="w-full text-left p-2.5 rounded-lg bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200 transition cursor-pointer"
                      >
                        <div className="font-bold text-amber-800 flex items-center justify-between gap-1">
                          <span>Questions Pending ({incompleteTests.length} Tests)</span>
                          <span>&rarr;</span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                          {incompleteTests[0].title} ({incompleteTests[0].savedQuestionsCount || 0}/
                          {incompleteTests[0].questions} Qs saved)
                        </div>
                      </button>
                    )}

                    {latestAttempt && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          setActiveSection("results");
                        }}
                        className="w-full text-left p-2.5 rounded-lg bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200 transition cursor-pointer"
                      >
                        <div className="font-bold text-emerald-700 flex items-center justify-between gap-1">
                          <span>Latest Exam Submission</span>
                          <span>&rarr;</span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                          {latestAttempt.studentName} scored {latestAttempt.score}/
                          {latestAttempt.totalMarks} in {latestAttempt.mockTestTitle}
                        </div>
                      </button>
                    )}

                    {latestTest ? (
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          setActiveSection("mock-tests");
                        }}
                        className="w-full text-left p-2.5 rounded-lg bg-red-50/70 hover:bg-red-100/70 border border-red-200 transition cursor-pointer"
                      >
                        <div className="font-bold text-red-700 flex items-center justify-between gap-1">
                          <span>Latest Mock Test Series</span>
                          <span>&rarr;</span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                          {latestTest.title} &bull; {latestTest.questions} Qs
                        </div>
                      </button>
                    ) : (
                      <div className="p-2 text-center text-slate-500">
                        All database records synced.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile Popup Trigger (No Dropdown Chevron Arrow) */}
            <div className="relative z-50">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  setAdminMenuOpen((prev) => !prev);
                }}
                aria-expanded={adminMenuOpen}
                aria-label="Open admin profile menu"
                className={`flex items-center gap-1.5 sm:gap-2 p-1 sm:pr-2.5 rounded-full border transition cursor-pointer ${
                  adminMenuOpen
                    ? "border-red-300 bg-red-50/70 ring-2 ring-red-100"
                    : "border-slate-200 bg-white hover:border-red-200 hover:bg-red-50/50"
                }`}
              >
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-red-600 to-red-800 text-white font-black text-[11px] flex items-center justify-center shadow-xs shrink-0">
                  {adminInitials}
                </div>
                <div className="hidden sm:block xl:hidden text-left text-xs pr-0.5">
                  <div className="font-bold text-slate-900 leading-tight max-w-[90px] truncate">
                    {adminFirstName}
                  </div>
                </div>
                <div className="hidden xl:block text-left text-xs pr-0.5">
                  <div className="font-bold text-slate-900 leading-tight max-w-[150px] truncate">
                    {adminUser.name}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">{roleSubtitle}</div>
                </div>
              </button>

              {adminMenuOpen && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 w-auto sm:w-68 bg-white border border-slate-200 rounded-xl shadow-xl py-2.5 px-3 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                  <div className="pb-2.5 border-b border-slate-100 flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-red-600 to-red-800 text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0">
                      {adminInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 truncate">{adminUser.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{adminUser.email}</div>
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.label}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${scopeMeta.badgeClass}`}
                        >
                          {scopeMeta.shortLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="py-2 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection("results");
                        setAdminMenuOpen(false);
                      }}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                      <span>Results &amp; Ranks</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdminMenuOpen(false);
                        setPwModalOpen(true);
                      }}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      <span>Change My Password</span>
                    </button>
                    <Link
                      href="/"
                      onClick={() => setAdminMenuOpen(false)}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 font-semibold text-slate-700 flex items-center gap-2"
                    >
                      <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                      </svg>
                      <span>Student Portal Home</span>
                    </Link>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full text-left px-2 py-1.5 rounded-md text-red-600 hover:bg-red-50 font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      <span>Log Out Admin</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Change Own Password Modal */}
      {pwModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleChangeOwnPassword(e)}
            className="bg-white rounded-lg max-w-sm w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">Change My Password</h3>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="text-slate-400 hover:text-red-600 text-lg font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Current Password *</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">New Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Confirm New Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-slate-600 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUpdatingPw}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isUpdatingPw ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}
    </header>
  );
}
