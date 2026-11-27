"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";

export interface AdminHeaderProps {
  adminUser: {
    name: string;
    email: string;
    role: string;
  };
  isSidebarOpen: boolean;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCollapsed: boolean;
  setIsCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  onLogout: () => void;
  onOpenSettings?: () => void;
}

export default function AdminHeader({
  adminUser,
  isSidebarOpen,
  setIsSidebarOpen,
  isCollapsed,
  setIsCollapsed,
  onLogout,
  onOpenSettings,
}: AdminHeaderProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-2xs">
      <div className="w-full px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          {/* Left: Mobile Toggle, Brand & Desktop Collapse */}
          <div className="flex items-center gap-3">
            {/* Mobile Hamburger Drawer Toggle */}
            <button
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="lg:hidden p-1.5 rounded-md text-gray-600 hover:text-red-600 hover:bg-red-50 border border-gray-200 cursor-pointer"
              aria-label="Toggle Navigation Drawer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Brand Logo Link */}
            <Link href="/admin/dashboard" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-md bg-red-600 p-1.5 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                <Image
                  src="/logo.png"
                  alt="Your Exams Test Logo"
                  width={28}
                  height={28}
                  priority
                  className="w-5 h-5 object-contain brightness-0 invert"
                />
              </div>
              <div className="flex flex-col">
                <div className="text-sm sm:text-base font-black tracking-tight text-gray-900 leading-none">
                  YOUR EXAMS TEST
                </div>
                <div className="text-[10px] font-bold text-red-600 tracking-wider uppercase mt-1 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse"></span>
                  <span>Admin Control Center</span>
                </div>
              </div>
            </Link>

            {/* Vertical Divider */}
            <div className="h-6 w-px bg-slate-200 hidden lg:block mx-1"></div>

            {/* Desktop Sidebar Collapse Toggle */}
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="hidden lg:flex w-8 h-8 items-center justify-center rounded-md text-slate-600 hover:text-red-600 hover:bg-red-50 border border-slate-200 transition cursor-pointer"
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

          {/* Center: System Status Pill */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>CBT Engine Online (14ms Zero Latency)</span>
            <span className="text-gray-300">|</span>
            <span className="text-gray-500 font-normal">Active Aspirants: 1,842</span>
          </div>

          {/* Right: Quick Actions & Profile */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Notifications Dropdown Toggle */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="w-8 h-8 rounded-md border border-gray-200 hover:border-red-200 hover:bg-red-50 flex items-center justify-center text-gray-600 hover:text-red-600 transition cursor-pointer relative"
                aria-label="View Platform Notifications"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-red-600"></span>
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-lg shadow-xl py-3 px-4 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                    <span className="font-bold text-gray-900 uppercase">System Alerts (3)</span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] text-red-600 font-semibold hover:underline cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="py-2 space-y-2">
                    <div className="p-2 rounded-md bg-red-50/70 border border-red-100">
                      <div className="font-bold text-red-700">Tab-Switch Warning</div>
                      <div className="text-[11px] text-gray-600 mt-0.5">
                        Candidate Karan Johri switched tabs twice during RRB NTPC mock.
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">4 mins ago</div>
                    </div>
                    <div className="p-2 rounded-md bg-emerald-50 border border-emerald-100">
                      <div className="font-bold text-emerald-800">Pro Pass Purchased</div>
                      <div className="text-[11px] text-gray-600 mt-0.5">
                        Pooja Sharma upgraded to 1-Year Ultimate Pass (₹999).
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">15 mins ago</div>
                    </div>
                    <div className="p-2 rounded-md bg-gray-50 border border-gray-100">
                      <div className="font-bold text-gray-800">Auto Backup Completed</div>
                      <div className="text-[11px] text-gray-600 mt-0.5">
                        14,500 questions and aspirant scorecards synced to cloud.
                      </div>
                      <div className="text-[10px] text-gray-400 mt-1">1 hour ago</div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAdminMenuOpen(!adminMenuOpen)}
                className="flex items-center gap-2 p-1 rounded-md border border-gray-200 hover:border-red-200 hover:bg-red-50 transition cursor-pointer"
              >
                <div className="w-7 h-7 rounded-md bg-gradient-to-br from-red-600 to-red-800 text-white font-black text-xs flex items-center justify-center shadow-xs">
                  {adminUser.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden xl:block text-left text-xs pr-1">
                  <div className="font-bold text-gray-900 leading-tight max-w-[150px] truncate">{adminUser.name}</div>
                  <div className="text-[10px] text-gray-500">{adminUser.role}</div>
                </div>
                <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {adminMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-gray-200 rounded-lg shadow-xl py-2 px-3 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                  <div className="pb-2 border-b border-gray-100">
                    <div className="font-bold text-gray-900 truncate">{adminUser.name}</div>
                    <div className="text-[11px] text-gray-500 truncate">{adminUser.email}</div>
                  </div>
                  <div className="py-2 space-y-1">
                    {onOpenSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSettings();
                          setAdminMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-gray-50 font-semibold text-gray-700 flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        <span>CBT Platform Settings</span>
                      </button>
                    )}
                    <Link
                      href="/"
                      onClick={() => setAdminMenuOpen(false)}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-gray-50 font-semibold text-gray-700 flex items-center gap-2"
                    >
                      <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                      </svg>
                      <span>Student Portal Home</span>
                    </Link>
                  </div>
                  <div className="pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full text-left px-2 py-1.5 rounded-md text-red-600 hover:bg-red-50 font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
    </header>
  );
}
