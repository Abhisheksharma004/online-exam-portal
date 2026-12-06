"use client";

import React from "react";
import { useAdmin } from "@/context/AdminContext";

export default function AdminAccessDenied({
  title = "Access Restricted",
  message = "Your current role does not have permission to view or manage this section.",
}: {
  title?: string;
  message?: string;
}) {
  const { setActiveSection } = useAdmin();

  return (
    <div className="p-6 sm:p-10 flex items-center justify-center min-h-[60vh]">
      <div className="max-w-md w-full bg-white rounded-xl border border-red-200 p-6 sm:p-8 text-center shadow-xs space-y-3">
        <div className="w-11 h-11 rounded-full bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>
        <h2 className="text-lg font-black text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500 leading-relaxed">{message}</p>
        <button
          type="button"
          onClick={() => setActiveSection("overview")}
          className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer"
        >
          <span>Back to Dashboard Overview</span>
        </button>
      </div>
    </div>
  );
}
