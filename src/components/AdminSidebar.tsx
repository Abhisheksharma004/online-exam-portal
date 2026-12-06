"use client";

import React from "react";
import { useAdmin, AdminNavSection } from "@/context/AdminContext";
import { getAdminRoleMeta, getDataScopeMeta } from "@/lib/adminRbac";

export type { AdminNavSection };

export interface AdminSidebarProps {
  activeSection?: AdminNavSection;
  onSelectSection?: (section: AdminNavSection) => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  isCollapsed?: boolean;
  totalTestsCount?: number;
  onLogout?: () => void;
}

export default function AdminSidebar({
  activeSection,
  onSelectSection,
  isSidebarOpen,
  setIsSidebarOpen,
  isCollapsed = false,
  totalTestsCount,
  onLogout,
}: AdminSidebarProps) {
  const {
    adminUser,
    adminAuthReady,
    canAccessSection,
    activeSection: contextSection,
    setActiveSection,
    totalTestsCount: contextCount,
    examCategories,
    uiQuestions,
    studentEnrollments,
    adminAttempts,
  } = useAdmin();
  const roleMeta = getAdminRoleMeta(adminUser?.role);
  const scopeMeta = getDataScopeMeta(adminUser?.dataScope, roleMeta.value);
  const currentSection = activeSection || contextSection;
  const testsCount = typeof totalTestsCount === "number" ? totalTestsCount : contextCount;
  const categoriesCount = examCategories.length;
  const questionsCount = uiQuestions.length;
  const aspirantsCount = studentEnrollments.length;
  const attemptsCount = adminAttempts.length;

  const handleNavClick = (section: AdminNavSection) => {
    setIsSidebarOpen(false);
    if (onSelectSection) {
      onSelectSection(section);
    }
    setActiveSection(section);
  };

  const navItems: Array<{
    id: AdminNavSection;
    label: string;
    icon: React.ReactNode;
    badge: number | null;
    tooltip: string;
  }> = [
    {
      id: "overview",
      label: "Dashboard Overview",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
          />
        </svg>
      ),
      badge: null,
      tooltip: "Dashboard Overview",
    },
    {
      id: "exam-categories",
      label: "Exam Categories",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
          />
        </svg>
      ),
      badge: categoriesCount,
      tooltip: `Exam Categories (${categoriesCount})`,
    },
    {
      id: "mock-tests",
      label: "Mock Tests Series",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
      ),
      badge: testsCount,
      tooltip: `Mock Tests Series (${testsCount})`,
    },
    {
      id: "questions",
      label: "Question Bank",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      ),
      badge: questionsCount,
      tooltip: `Question Bank (${questionsCount} Qs)`,
    },
    {
      id: "aspirants",
      label: "Aspirants Directory",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
          />
        </svg>
      ),
      badge: aspirantsCount,
      tooltip: `Aspirants Directory (${aspirantsCount})`,
    },
    {
      id: "results",
      label: "Results & Ranks",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
      ),
      badge: attemptsCount,
      tooltip: `Results & Ranks (${attemptsCount})`,
    },
    {
      id: "users",
      label: "Users",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
      ),
      badge: null,
      tooltip: "Manage Admin Users",
    },
  ];

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-xs animate-in fade-in"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 lg:top-16 z-50 lg:z-30 h-dvh lg:h-[calc(100vh-4rem)] shrink-0 bg-white border-r border-slate-200 p-3 sm:p-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-2.5 flex flex-col justify-between transition-transform duration-200 overflow-y-auto ${
          isSidebarOpen ? "translate-x-0 w-72 shadow-2xl" : "-translate-x-full lg:translate-x-0"
        } ${isCollapsed ? "lg:w-[68px]" : "lg:w-60"}`}
      >
        <div>
          {/* Mobile Drawer Header */}
          <div className="lg:hidden pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
            <div className="font-black text-xs text-slate-900 tracking-tight">
              ADMIN MENU
            </div>
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="w-7 h-7 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold cursor-pointer"
              aria-label="Close Admin Menu"
            >
              ✕
            </button>
          </div>

          <nav className="space-y-1 text-xs font-bold">
            {navItems
              .filter((item) =>
                adminAuthReady ? canAccessSection(item.id) : item.id === "overview"
              )
              .map((item) => {
              const isActive = currentSection === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                    isCollapsed ? "justify-center p-2.5" : "justify-between px-2.5 py-2"
                  } ${
                    isActive
                      ? "bg-red-600 text-white shadow-2xs"
                      : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                  }`}
                  title={isCollapsed ? item.tooltip : undefined}
                >
                  <div className={`flex items-center ${isCollapsed ? "justify-center" : "gap-2.5"}`}>
                    <div className="relative">
                      {item.icon}
                      {isCollapsed && item.id === "mock-tests" && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-600"></span>
                      )}
                    </div>
                    {!isCollapsed && <span>{item.label}</span>}
                  </div>
                  {!isCollapsed && typeof item.badge === "number" && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-black ${
                        isActive ? "bg-white/20 text-white" : "bg-red-50 text-red-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  {isCollapsed && (
                    <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                      {item.tooltip}
                    </div>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          {!isCollapsed ? (
            <div className="p-2.5 rounded-md bg-red-50/70 border border-red-100 text-xs">
              <div className="font-bold text-red-900 flex items-center justify-between gap-1">
                <span>{roleMeta.label}</span>
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded border font-black uppercase ${scopeMeta.badgeClass}`}
                >
                  {scopeMeta.shortLabel}
                </span>
              </div>
              <p className="text-[11px] text-red-700/80 mt-1">
                {testsCount} tests &bull; {questionsCount} bilingual questions synced.
              </p>
            </div>
          ) : (
            <div
              className="p-1.5 rounded-md bg-red-50 border border-red-100 text-center"
              title="Exam Portal Engine Live"
            >
              <span className="text-[9px] font-black text-red-600 block leading-tight">
                LIVE
              </span>
            </div>
          )}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title={isCollapsed ? "Log Out Admin" : undefined}
              className={`w-full flex items-center rounded-md border border-slate-200 hover:border-red-200 hover:bg-red-50 text-red-600 font-bold text-xs transition cursor-pointer ${
                isCollapsed ? "justify-center p-2" : "justify-center gap-2 px-3 py-2"
              }`}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              {!isCollapsed && <span>Log Out</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
