"use client";

import React from "react";
import { useAdmin, AdminNavSection } from "@/context/AdminContext";

export type { AdminNavSection };

export interface AdminSidebarProps {
  activeSection?: AdminNavSection;
  onSelectSection?: (section: AdminNavSection) => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  isCollapsed?: boolean;
  totalTestsCount?: number;
}

export default function AdminSidebar({
  activeSection,
  onSelectSection,
  isSidebarOpen,
  setIsSidebarOpen,
  isCollapsed = false,
  totalTestsCount,
}: AdminSidebarProps) {
  const {
    activeSection: contextSection,
    setActiveSection,
    totalTestsCount: contextCount,
    examCategories,
  } = useAdmin();
  const currentSection = activeSection || contextSection;
  const testsCount = typeof totalTestsCount === "number" ? totalTestsCount : contextCount;
  const categoriesCount = examCategories.length;

  const handleNavClick = (section: AdminNavSection) => {
    setIsSidebarOpen(false);
    if (onSelectSection) {
      onSelectSection(section);
    }
    setActiveSection(section);
  };

  const navItems = [
    {
      id: "overview" as AdminNavSection,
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
      id: "exam-categories" as AdminNavSection,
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
      id: "mock-tests" as AdminNavSection,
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
      id: "live-cbt" as AdminNavSection,
      label: "Live CBT Sessions",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 10V3L4 14h7v7l9-11h-7z"
          />
        </svg>
      ),
      pulse: true,
      tooltip: "Live CBT Sessions",
    },
    {
      id: "questions" as AdminNavSection,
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
      badge: null,
      tooltip: "Question Bank (14,500+ Qs)",
    },
    {
      id: "aspirants" as AdminNavSection,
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
      badge: null,
      tooltip: "Aspirants Directory",
    },
    {
      id: "revenue" as AdminNavSection,
      label: "Pass & Revenue",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      ),
      badge: null,
      tooltip: "Pass & Revenue Analytics",
    },
    {
      id: "settings" as AdminNavSection,
      label: "CBT Rules & Config",
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
      ),
      badge: null,
      tooltip: "CBT Rules & Config",
    },
  ];

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/40 z-30 lg:hidden backdrop-blur-2xs animate-in fade-in"
        />
      )}

      {/* Main Sidebar */}
      <aside
        className={`fixed lg:sticky top-16 z-30 h-[calc(100vh-4rem)] shrink-0 bg-white border-r border-slate-200 p-2.5 flex flex-col justify-between transition-all duration-200 ${
          isSidebarOpen ? "translate-x-0 w-64 shadow-2xl" : "-translate-x-full lg:translate-x-0"
        } ${isCollapsed ? "lg:w-[68px]" : "lg:w-60"}`}
      >
        <div>
          <nav className="space-y-1 text-xs font-bold">
            {navItems.map((item) => {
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
                      {isCollapsed && item.pulse && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      )}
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
                  {!isCollapsed && item.pulse && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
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

        {/* Sidebar Footer Card */}
        <div className="pt-2 border-t border-slate-100">
          {!isCollapsed ? (
            <div className="p-2.5 rounded-md bg-red-50/70 border border-red-100 text-xs">
              <div className="font-bold text-red-900 flex items-center justify-between">
                <span>NTA Engine v2.4</span>
                <span className="text-[9px] bg-red-600 text-white px-1.5 py-0.5 rounded font-black">
                  ACTIVE
                </span>
              </div>
              <p className="text-[11px] text-red-700/80 mt-1">
                TCS &amp; NTA authentic exam timing &amp; negative marking synchronized.
              </p>
            </div>
          ) : (
            <div
              className="p-1.5 rounded-md bg-red-50 border border-red-100 text-center"
              title="NTA Engine v2.4 Active"
            >
              <span className="text-[9px] font-black text-red-600 block leading-tight">
                NTA
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
