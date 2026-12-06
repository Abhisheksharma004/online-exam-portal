"use client";

import React, { useMemo, useState } from "react";
import AdminActionButtons from "@/components/AdminActionButtons";
import { toast } from "@/components/ToastProvider";
import { useAdmin } from "@/context/AdminContext";
import { canDeleteAttempts, isFullDataAccess } from "@/lib/adminRbac";

export default function AdminResultsPage() {
  const {
    adminUser,
    testsList,
    adminAttempts,
    attemptsLoading,
    attemptsError,
    refreshAttempts,
    refreshMockTests,
    deleteAttempt,
  } = useAdmin();

  const [attemptSearch, setAttemptSearch] = useState("");
  const [attemptTestFilter, setAttemptTestFilter] = useState("ALL");
  const [deletingAttemptId, setDeletingAttemptId] = useState<number | null>(null);
  const [clearingTestAttempts, setClearingTestAttempts] = useState(false);
  const allowDeleteAttempts = canDeleteAttempts(adminUser?.role, adminUser?.permissions);

  const filteredAdminAttempts = useMemo(() => {
    const q = attemptSearch.trim().toLowerCase();
    return adminAttempts.filter((a) => {
      const matchesTest =
        attemptTestFilter === "ALL" || String(a.mockTestId) === attemptTestFilter;
      if (!matchesTest) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.studentEmail.toLowerCase().includes(q) ||
        a.mockTestTitle.toLowerCase().includes(q) ||
        a.categoryCode.toLowerCase().includes(q)
      );
    });
  }, [adminAttempts, attemptSearch, attemptTestFilter]);

  const avgAccuracy =
    adminAttempts.length > 0
      ? Math.round(adminAttempts.reduce((sum, a) => sum + a.accuracy, 0) / adminAttempts.length)
      : 0;

  const avgScorePct =
    adminAttempts.length > 0
      ? Math.round(
          adminAttempts.reduce(
            (sum, a) => sum + (a.totalMarks > 0 ? (a.score / a.totalMarks) * 100 : 0),
            0
          ) / adminAttempts.length
        )
      : 0;

  const distinctTestedSeriesCount = useMemo(
    () => new Set(adminAttempts.map((a) => a.mockTestId)).size,
    [adminAttempts]
  );

  const handleDeleteAttemptRecord = async (attemptId: number) => {
    if (!confirm("Delete this submitted exam attempt from database?")) return;
    setDeletingAttemptId(attemptId);
    try {
      await deleteAttempt(attemptId);
      await refreshMockTests(true);
      toast.success("Exam attempt deleted from database.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete attempt.");
    } finally {
      setDeletingAttemptId(null);
    }
  };

  const handleClearTestAttempts = async () => {
    if (attemptTestFilter === "ALL") return;
    const selectedTest = testsList.find((t) => String(t.dbId ?? t.id) === attemptTestFilter);
    const title = selectedTest?.title || `Test #${attemptTestFilter}`;
    if (!confirm(`Clear ALL submitted attempts for "${title}" from database?`)) return;

    setClearingTestAttempts(true);
    try {
      const res = await fetch(
        `/api/admin/attempts?mockTestId=${encodeURIComponent(attemptTestFilter)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to clear attempts.");
      }
      await Promise.all([refreshAttempts(true), refreshMockTests(true)]);
      toast.success(`Cleared all attempts for "${title}".`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to clear attempts.");
    } finally {
      setClearingTestAttempts(false);
    }
  };

  const handleExportResultsCsv = () => {
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = [
      ["Attempt ID", "Rank", "Candidates", "Aspirant Name", "Email", "Mock Test", "Category", "Score", "Total Marks", "Accuracy %", "Time (Mins)", "Submitted At"],
      ...filteredAdminAttempts.map((a) => [
        a.attemptId,
        a.rank,
        a.totalTestCandidates,
        a.studentName,
        a.studentEmail,
        a.mockTestTitle,
        a.categoryCode,
        a.score,
        a.totalMarks,
        a.accuracy,
        a.timeSpentMinutes,
        new Date(a.submittedAt).toLocaleString("en-IN"),
      ]),
    ];
    const csv = rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `exam-results-${attemptTestFilter === "ALL" ? "all" : `test-${attemptTestFilter}`}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length - 1} result rows to CSV.`);
  };

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Results &amp; Test Leaderboards
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time submitted mock exams, calculated AIR rankings, accuracy metrics, and database cleanup.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {adminUser && !isFullDataAccess(adminUser) && (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              Own Data Only
            </span>
          )}
          <button
            type="button"
            onClick={handleExportResultsCsv}
            disabled={filteredAdminAttempts.length === 0}
            className="px-3.5 py-2 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition cursor-pointer"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void refreshAttempts(false)}
            disabled={attemptsLoading}
            className="p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer disabled:opacity-50"
            title="Refresh Real-Time Attempts"
            aria-label="Refresh Exam Results"
          >
            <svg
              className={`w-4 h-4 ${attemptsLoading ? "animate-spin text-red-600" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {attemptsError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs">
          <div className="text-red-700 font-semibold">Database Error: {attemptsError}</div>
          <button
            type="button"
            onClick={() => void refreshAttempts(false)}
            className="px-2.5 py-1 rounded bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Core KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="text-slate-500 text-xs font-bold">Total Submissions</div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {attemptsLoading && adminAttempts.length === 0 ? "..." : adminAttempts.length}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1">
            Live Attempt Records
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="text-slate-500 text-xs font-bold">Average Accuracy</div>
          <div className="text-2xl font-black text-emerald-600 mt-2">
            {adminAttempts.length > 0 ? `${avgAccuracy}%` : "--"}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            Across all attempts
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="text-slate-500 text-xs font-bold">Avg Score Rate</div>
          <div className="text-2xl font-black text-red-600 mt-2">
            {adminAttempts.length > 0 ? `${avgScorePct}%` : "--"}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            Marks percentage
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="text-slate-500 text-xs font-bold">Tests Attempted</div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {distinctTestedSeriesCount} Series
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            Out of {testsList.length} mock tests
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:flex-1">
          <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={attemptSearch}
            onChange={(e) => setAttemptSearch(e.target.value)}
            placeholder="Search student name, email, mock test, or category..."
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
          />
          {attemptSearch && (
            <button
              type="button"
              onClick={() => setAttemptSearch("")}
              aria-label="Clear results search"
              className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <select
            value={attemptTestFilter}
            onChange={(e) => setAttemptTestFilter(e.target.value)}
            className="w-full sm:w-64 bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
          >
            <option value="ALL">All Mock Tests ({adminAttempts.length})</option>
            {testsList.map((t) => (
              <option key={t.dbId ?? t.id} value={String(t.dbId ?? t.id)}>
                {t.title}
              </option>
            ))}
          </select>

          {allowDeleteAttempts && attemptTestFilter !== "ALL" && filteredAdminAttempts.length > 0 && (
            <button
              type="button"
              disabled={clearingTestAttempts}
              onClick={() => void handleClearTestAttempts()}
              className="w-full sm:w-auto px-3 py-1.5 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs whitespace-nowrap transition cursor-pointer disabled:opacity-50"
            >
              {clearingTestAttempts ? "Clearing..." : "Clear Test Attempts"}
            </button>
          )}
        </div>
      </div>

      {/* Attempts Leaderboard Table + Mobile Cards */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        {/* Mobile Touch Cards (sm:hidden) */}
        <div className="sm:hidden divide-y divide-slate-100">
          {attemptsLoading && adminAttempts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 font-bold">
              Loading submitted test attempts...
            </div>
          ) : filteredAdminAttempts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 space-y-2">
              <div>No exam submissions match your filter.</div>
              {(attemptSearch || attemptTestFilter !== "ALL") && (
                <button
                  type="button"
                  onClick={() => {
                    setAttemptSearch("");
                    setAttemptTestFilter("ALL");
                  }}
                  className="px-3 py-1.5 rounded bg-slate-900 text-white font-bold text-xs cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            filteredAdminAttempts.map((att) => (
              <div key={att.attemptId} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{att.studentName}</div>
                    <div className="text-[11px] text-slate-500 truncate">{att.mockTestTitle}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-black text-[10px] shrink-0">
                    Rank #{att.rank}/{att.totalTestCandidates}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="font-bold">
                    <span className="text-red-600">{att.score}/{att.totalMarks}</span>
                    <span className="text-slate-300 mx-1.5">&bull;</span>
                    <span className="text-emerald-600">{att.accuracy}% Acc</span>
                    <span className="text-slate-300 mx-1.5">&bull;</span>
                    <span className="text-slate-500">{att.timeSpentMinutes}m</span>
                  </div>
                  {allowDeleteAttempts && (
                    <AdminActionButtons
                      onDelete={() => void handleDeleteAttemptRecord(att.attemptId)}
                      isDeleting={deletingAttemptId === att.attemptId}
                      itemLabel={`${att.studentName}'s Attempt`}
                    />
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Rank</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Aspirant</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Mock Test</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Score</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Accuracy</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Q Breakdown</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Time &amp; Date</th>
                {allowDeleteAttempts && (
                  <th className="py-2.5 px-3 whitespace-nowrap text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attemptsLoading && adminAttempts.length === 0 ? (
                <tr>
                  <td colSpan={allowDeleteAttempts ? 8 : 7} className="py-12 text-center text-slate-500 font-bold">
                    Loading submitted exam attempts...
                  </td>
                </tr>
              ) : filteredAdminAttempts.length === 0 ? (
                <tr>
                  <td colSpan={allowDeleteAttempts ? 8 : 7} className="py-12 text-center text-slate-400 space-y-2">
                    <div>
                      {adminAttempts.length === 0
                        ? "No exam submissions recorded yet."
                        : "No exam submissions match your filter."}
                    </div>
                    {(attemptSearch || attemptTestFilter !== "ALL") && (
                      <button
                        type="button"
                        onClick={() => {
                          setAttemptSearch("");
                          setAttemptTestFilter("ALL");
                        }}
                        className="px-3 py-1.5 rounded bg-slate-900 text-white font-bold text-xs cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredAdminAttempts.map((att) => (
                  <tr key={att.attemptId} className="hover:bg-red-50/20 transition">
                    <td className="py-2.5 px-3 whitespace-nowrap font-black">
                      {att.rank === 1 ? (
                        <span className="text-amber-600">#1 Topper</span>
                      ) : (
                        <span className="text-slate-700">#{att.rank}</span>
                      )}
                      <span className="text-[10px] text-slate-400 font-normal ml-1">
                        /{att.totalTestCandidates}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{att.studentName}</div>
                      <div className="text-[11px] text-slate-500">{att.studentEmail}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900 max-w-[220px] truncate">
                        {att.mockTestTitle}
                      </div>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-semibold">
                        {att.categoryCode}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-bold text-red-600">
                      {att.score} / {att.totalMarks}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                        {att.accuracy}%
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                      <span className="text-emerald-700 font-bold">{att.correctCount}C</span>
                      <span className="text-slate-300 mx-1">/</span>
                      <span className="text-red-600 font-bold">{att.incorrectCount}W</span>
                      <span className="text-slate-300 mx-1">/</span>
                      <span className="text-slate-500">{att.unattemptedCount}S</span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-500">
                      <div>{att.timeSpentMinutes} mins</div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(att.submittedAt).toLocaleDateString()}
                      </div>
                    </td>
                    {allowDeleteAttempts && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <AdminActionButtons
                          onDelete={() => void handleDeleteAttemptRecord(att.attemptId)}
                          isDeleting={deletingAttemptId === att.attemptId}
                          itemLabel={`${att.studentName}'s Attempt`}
                        />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
