"use client";

import React, { useMemo, useState } from "react";
import AdminActionButtons from "@/components/AdminActionButtons";
import AdminAccessDenied from "@/components/AdminAccessDenied";
import { toast } from "@/components/ToastProvider";
import { useAdmin } from "@/context/AdminContext";
import { isFullDataAccess } from "@/lib/adminRbac";

export default function AdminDashboardPage() {
  const {
    adminUser,
    adminAuthReady,
    canAccessSection,
    activeSection,
    setActiveSection,
    testsList,
    createMockTest,
    deleteMockTest,
    examCategories,
    uiQuestions,
    totalDbStudents,
    refreshMockTests,
    refreshExamCategories,
    refreshQuestions,
    studentEnrollments,
    registeredStudents,
    totalEnrollmentRecords,
    enrollmentsLoading,
    enrollmentsError,
    refreshEnrollments,
    removeEnrollment,
    adminAttempts,
    refreshAttempts,
  } = useAdmin();

  // Search & Filters for Mock Tests
  const [testSearch, setTestSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  // Modal: Create Mock Test
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("SSC");
  const [newExamName, setNewExamName] = useState("SSC CGL");
  const [newQuestions, setNewQuestions] = useState(100);
  const [newDuration, setNewDuration] = useState(60);
  const [newTotalMarks, setNewTotalMarks] = useState(200);
  const [newNegativeMark, setNewNegativeMark] = useState("0.50");
  const [newIsFree, setNewIsFree] = useState(true);

  // Enrollment & Registered Students Directory Filters & Modal
  const [aspirantTab, setAspirantTab] = useState<"enrolled" | "registered">("enrolled");
  const [enrollSearch, setEnrollSearch] = useState("");
  const [enrollTestFilter, setEnrollTestFilter] = useState("ALL");
  const [viewingStudentId, setViewingStudentId] = useState<number | null>(null);
  const [removingEnrollmentId, setRemovingEnrollmentId] = useState<number | null>(null);

  const filteredStudentEnrollments = useMemo(() => {
    const q = enrollSearch.trim().toLowerCase();
    return studentEnrollments.filter((group) => {
      const matchesTest =
        enrollTestFilter === "ALL" ||
        group.tests.some((t) => String(t.mockTestId) === enrollTestFilter);
      if (!matchesTest) return false;

      if (!q) return true;
      return (
        group.studentName.toLowerCase().includes(q) ||
        group.studentEmail.toLowerCase().includes(q) ||
        group.studentPhone.toLowerCase().includes(q) ||
        group.targetExam.toLowerCase().includes(q) ||
        group.tests.some((t) => t.mockTestTitle.toLowerCase().includes(q))
      );
    });
  }, [studentEnrollments, enrollSearch, enrollTestFilter]);

  const viewingStudentGroup =
    viewingStudentId !== null
      ? studentEnrollments.find((g) => g.studentId === viewingStudentId) || null
      : null;

  const filteredRegisteredStudents = useMemo(() => {
    const q = enrollSearch.trim().toLowerCase();
    if (!q) return registeredStudents;
    return registeredStudents.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        s.studentEmail.toLowerCase().includes(q) ||
        s.studentPhone.toLowerCase().includes(q) ||
        s.targetExam.toLowerCase().includes(q) ||
        s.location.toLowerCase().includes(q)
    );
  }, [registeredStudents, enrollSearch]);

  const handleExportAspirantsCsv = () => {
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows =
      aspirantTab === "enrolled"
        ? [
            ["Student ID", "Name", "Email", "Phone", "Target Exam", "Enrolled Count", "Tests"],
            ...filteredStudentEnrollments.map((g) => [
              `STU-${g.studentId}`,
              g.studentName,
              g.studentEmail,
              g.studentPhone,
              g.targetExam,
              g.totalEnrolled,
              g.tests.map((t) => t.mockTestTitle).join(" | "),
            ]),
          ]
        : [
            ["Student ID", "Name", "Email", "Phone", "Target Exam", "Location", "Profile Status", "Enrolled Tests", "Attempts"],
            ...filteredRegisteredStudents.map((s) => [
              `STU-${s.studentId}`,
              s.studentName,
              s.studentEmail,
              s.studentPhone,
              s.targetExam,
              s.location || "-",
              s.isProfileCompleted ? "Verified" : "Incomplete",
              s.enrolledCount,
              s.attemptCount,
            ]),
          ];
    const csv = rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aspirants-${aspirantTab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length - 1} student records to CSV.`);
  };

  const handleRemoveStudentEnrollment = async (enrollmentId: number) => {
    if (!confirm("Remove this student's enrollment from this mock test?")) return;
    setRemovingEnrollmentId(enrollmentId);
    try {
      await removeEnrollment(enrollmentId);
      toast.success("Enrollment removed from database.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to remove enrollment.");
    } finally {
      setRemovingEnrollmentId(null);
    }
  };

  // Toast Notification
  const showToast = (msg: string) => {
    toast.success(msg);
  };

  // Handlers
  const handleCreateMockTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.error("Please enter a test title.");
      return;
    }

    try {
      const created = await createMockTest({
        title: newTitle.trim(),
        category: newCategory,
        examName: newExamName.trim() || newCategory,
        sections: [
          {
            name: "Full Test Section",
            questions: Number(newQuestions) || 100,
            durationMinutes: Number(newDuration) || 60,
          },
        ],
        totalMarks: Number(newTotalMarks) || 200,
        negativeMarking: newNegativeMark.trim() || "0.50 marks",
        languages: ["English", "Hindi"],
        isFree: newIsFree,
      });

      setIsCreateModalOpen(false);
      setNewTitle("");
      showToast(`"${created.title}" published successfully!`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to publish mock test.");
    }
  };

  const handleDeleteTest = async (testId: string) => {
    const toDelete = testsList.find((t) => t.id === testId);
    if (!toDelete || !toDelete.dbId) return;

    if (confirm(`Are you sure you want to delete "${toDelete.title}"?`)) {
      try {
        await deleteMockTest(toDelete.dbId);
        showToast("Mock test deleted successfully.");
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Failed to delete mock test.");
      }
    }
  };

  // Filtered Tests
  const filteredTests = testsList.filter((t) => {
    const matchesCategory = selectedCategory === "ALL" || t.category === selectedCategory;
    const matchesQuery =
      t.title.toLowerCase().includes(testSearch.toLowerCase()) ||
      t.examName.toLowerCase().includes(testSearch.toLowerCase());
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
          {/* =========================================================================
              VIEW 1: OVERVIEW (METRICS, RECENT STATS & GRAPHS)
          ========================================================================== */}
          {activeSection === "overview" && (
            <div className="space-y-6">
              {/* Header Title */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Examination Command Dashboard
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live overview of exam categories, mock test series, saved questions, and aspirant enrollments.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {adminUser && !isFullDataAccess(adminUser) && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                      Own Data Only
                    </span>
                  )}
                  <span className="text-xs text-slate-500 font-medium">Live Synced</span>
                  <button
                    type="button"
                    onClick={() => {
                      void Promise.all([
                        refreshMockTests(true),
                        refreshExamCategories(true),
                        refreshQuestions(true),
                        refreshEnrollments(true),
                        refreshAttempts(true),
                      ]).then(() => showToast("All dashboard metrics refreshed!"));
                    }}
                    className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                    title="Refresh Live Data"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* 4 Core KPI Cards (Clean rounded-lg border radius) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                    <span>Registered Aspirants</span>
                    <span className="p-1.5 rounded-md bg-red-50 text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                      </svg>
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-2">
                    {totalDbStudents.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-emerald-600 font-bold mt-1">
                    {studentEnrollments.length} enrolled in tests
                  </div>
                </div>

                <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                    <span>Active Mock Tests</span>
                    <span className="p-1.5 rounded-md bg-red-50 text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-2">{testsList.length} Series</div>
                  <div className="text-[11px] text-emerald-600 font-bold mt-1">
                    {examCategories.length} exam categories
                  </div>
                </div>

                <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                    <span>Saved Questions</span>
                    <span className="p-1.5 rounded-md bg-red-50 text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-2">
                    {uiQuestions.length.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 font-semibold mt-1">
                    Bilingual EN / HI bank
                  </div>
                </div>

                <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
                    <span>Active Enrollments</span>
                    <span className="p-1.5 rounded-md bg-red-50 text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                    </span>
                  </div>
                  <div className="text-2xl font-black text-red-600 mt-2">
                    {totalEnrollmentRecords.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 font-semibold mt-1">
                    Across all mock series
                  </div>
                </div>
              </div>

              {/* Grid: Published Mock Tests & Quick Management Actions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* 8 Cols: Mock Test Series Snapshot */}
                <div className="lg:col-span-8 bg-white rounded-lg p-5 border border-slate-200 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <h2 className="text-sm font-black text-slate-900">
                        Published Mock Test Series
                      </h2>
                      <p className="text-xs text-slate-500">
                        Live mock tests configured with saved question counts and attempts.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("mock-tests")}
                      className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>Manage All ({testsList.length})</span>
                      <span>&rarr;</span>
                    </button>
                  </div>

                  {testsList.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-md border border-dashed border-slate-200">
                      No mock test series created yet. Go to Mock Tests Series to publish one.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px]">
                          <tr>
                            <th className="py-2.5 px-3">Mock Test Title</th>
                            <th className="py-2.5 px-3">Category</th>
                            <th className="py-2.5 px-3">Saved Qs</th>
                            <th className="py-2.5 px-3">Enrolled</th>
                            <th className="py-2.5 px-3 text-right">Attempts</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {testsList.slice(0, 6).map((t) => (
                            <tr key={t.id} className="hover:bg-slate-50/70 transition">
                              <td className="py-3 px-3 font-bold text-slate-900 max-w-[220px] truncate">
                                {t.title}
                              </td>
                              <td className="py-3 px-3">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                                  {t.category}
                                </span>
                              </td>
                              <td className="py-3 px-3 font-bold text-slate-800">
                                {t.savedQuestionsCount ?? 0} / {t.questions}
                              </td>
                              <td className="py-3 px-3 font-semibold text-red-600">
                                {(t.enrolledCount ?? 0).toLocaleString()}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-slate-700">
                                {t.participants.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 4 Cols: Quick Admin Shortcuts */}
                <div className="lg:col-span-4 bg-white rounded-lg p-5 border border-slate-200 shadow-2xs space-y-4">
                  <div className="pb-3 border-b border-slate-100">
                    <h2 className="text-sm font-black text-slate-900">
                      Quick Control Actions
                    </h2>
                    <p className="text-xs text-slate-500">
                      Jump directly to active management modules.
                    </p>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {(!adminAuthReady || canAccessSection("exam-categories")) && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("exam-categories")}
                        className="w-full p-3 rounded-md bg-slate-50/80 hover:bg-red-50/50 border border-slate-200 hover:border-red-200 flex items-center justify-between text-left transition cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-900">Exam Categories</div>
                          <div className="text-[11px] text-slate-500">{examCategories.length} active categories</div>
                        </div>
                        <span className="text-red-600 font-black">&rarr;</span>
                      </button>
                    )}

                    {(!adminAuthReady || canAccessSection("mock-tests")) && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("mock-tests")}
                        className="w-full p-3 rounded-md bg-slate-50/80 hover:bg-red-50/50 border border-slate-200 hover:border-red-200 flex items-center justify-between text-left transition cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-900">Mock Tests Series</div>
                          <div className="text-[11px] text-slate-500">{testsList.length} published tests</div>
                        </div>
                        <span className="text-red-600 font-black">&rarr;</span>
                      </button>
                    )}

                    {(!adminAuthReady || canAccessSection("questions")) && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("questions")}
                        className="w-full p-3 rounded-md bg-slate-50/80 hover:bg-red-50/50 border border-slate-200 hover:border-red-200 flex items-center justify-between text-left transition cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-900">Question Bank</div>
                          <div className="text-[11px] text-slate-500">{uiQuestions.length} bilingual questions</div>
                        </div>
                        <span className="text-red-600 font-black">&rarr;</span>
                      </button>
                    )}

                    {(!adminAuthReady || canAccessSection("aspirants")) && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("aspirants")}
                        className="w-full p-3 rounded-md bg-slate-50/80 hover:bg-red-50/50 border border-slate-200 hover:border-red-200 flex items-center justify-between text-left transition cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-900">Aspirants Directory</div>
                          <div className="text-[11px] text-slate-500">{totalEnrollmentRecords} total enrollments</div>
                        </div>
                        <span className="text-red-600 font-black">&rarr;</span>
                      </button>
                    )}

                    {(!adminAuthReady || canAccessSection("users")) && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("users")}
                        className="w-full p-3 rounded-md bg-slate-50/80 hover:bg-red-50/50 border border-slate-200 hover:border-red-200 flex items-center justify-between text-left transition cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-900">Admin Users</div>
                          <div className="text-[11px] text-slate-500">Manage console users &amp; roles</div>
                        </div>
                        <span className="text-red-600 font-black">&rarr;</span>
                      </button>
                    )}

                    {(!adminAuthReady || canAccessSection("results")) && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("results")}
                        className="w-full p-3 rounded-md bg-slate-50/80 hover:bg-red-50/50 border border-slate-200 hover:border-red-200 flex items-center justify-between text-left transition cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-900">Results &amp; Ranks</div>
                          <div className="text-[11px] text-slate-500">{adminAttempts.length} submitted exams</div>
                        </div>
                        <span className="text-red-600 font-black">&rarr;</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              VIEW 2: MOCK TESTS SERIES MANAGEMENT (CRUD)
          ========================================================================== */}
          {activeSection === "mock-tests" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Mock Test Series Catalog
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Create, edit, configure marking schemes, and publish competitive test series.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-3.5 py-2 rounded-md bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Create New Mock Test</span>
                </button>
              </div>

              {/* Filters Bar */}
              <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex flex-col md:flex-row gap-3 items-center justify-between">
                <div className="relative w-full md:w-96">
                  <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    type="text"
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    placeholder="Search test series by title, exam, or keyword..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>

                <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
                  {["ALL", "SSC", "Railway", "Banking", "Teaching", "Defense"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                        selectedCategory === cat
                          ? "bg-red-600 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Test Catalog Table */}
              <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="py-3 px-4">Test Title</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Exam Specs</th>
                        <th className="py-3 px-4">Access Tier</th>
                        <th className="py-3 px-4">Aspirants</th>
                        <th className="py-3 px-4">Rating</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTests.map((test) => (
                        <tr key={test.id} className="hover:bg-red-50/20 transition">
                          <td className="py-3 px-4 font-bold text-slate-900 max-w-sm">
                            <div className="truncate">{test.title}</div>
                            <span className="text-[10px] text-slate-400 font-mono">
                              ID: {test.id}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                              {test.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            <div className="font-bold text-slate-800">
                              {test.questions} Qs &bull; {test.durationMinutes} Mins
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              Max Marks: {test.totalMarks}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {test.isFree ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                                Free Starter
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200">
                                Pro Pass Required
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-black text-slate-900">
                            {test.participants.toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-bold text-slate-800">★ {test.rating}</span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => showToast(`Configuring question sets for ${test.title}`)}
                              className="text-slate-600 hover:text-red-600 font-bold text-[11px] cursor-pointer"
                            >
                              Edit Qs
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteTest(test.id)}
                              className="text-red-600 hover:text-red-800 font-bold text-[11px] cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              VIEW 5: ASPIRANTS & ENROLLED TESTS DIRECTORY (GROUPED BY STUDENT)
          ========================================================================== */}
          {activeSection === "aspirants" && adminAuthReady && !canAccessSection("aspirants") && (
            <AdminAccessDenied
              title="Aspirants Directory Restricted"
              message="Teachers do not have permission to view or manage the Aspirants Directory."
            />
          )}

          {activeSection === "aspirants" && (!adminAuthReady || canAccessSection("aspirants")) && (
            <div className="space-y-5 sm:space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Aspirants &amp; Enrollment Directory
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    View enrolled aspirants or browse all registered aspirant accounts.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="px-3 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700">
                    Enrolled: <strong className="text-red-600">{studentEnrollments.length}</strong>
                  </span>
                  <span className="px-3 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700">
                    Registered: <strong className="text-slate-900">{registeredStudents.length}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleExportAspirantsCsv}
                    className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition"
                  >
                    Export CSV
                  </button>
                </div>
              </div>

              {/* View Mode Toggle + Filter Bar */}
              <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
                  <button
                    type="button"
                    onClick={() => setAspirantTab("enrolled")}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                      aspirantTab === "enrolled"
                        ? "bg-red-600 text-white shadow-2xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    Enrolled Students ({studentEnrollments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAspirantTab("registered")}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
                      aspirantTab === "registered"
                        ? "bg-red-600 text-white shadow-2xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    All Registered Accounts ({registeredStudents.length})
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className={`relative ${aspirantTab === "enrolled" ? "sm:col-span-6" : "sm:col-span-10"}`}>
                    <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      type="text"
                      value={enrollSearch}
                      onChange={(e) => setEnrollSearch(e.target.value)}
                      placeholder="Search student name, email, phone, or target exam..."
                      className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                    />
                    {enrollSearch && (
                      <button
                        type="button"
                        onClick={() => setEnrollSearch("")}
                        aria-label="Clear aspirant search"
                        className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {aspirantTab === "enrolled" && (
                    <div className="sm:col-span-4">
                      <select
                        value={enrollTestFilter}
                        onChange={(e) => setEnrollTestFilter(e.target.value)}
                        className="w-full bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
                      >
                        <option value="ALL">All Mock Tests</option>
                        {testsList.map((t) => (
                          <option key={t.dbId ?? t.id} value={String(t.dbId ?? t.id)}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="sm:col-span-2 text-right">
                    <button
                      type="button"
                      onClick={() => void refreshEnrollments(false)}
                      className="w-full py-1.5 px-3 rounded-md border border-slate-200 bg-slate-50 hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-slate-700 font-bold text-xs transition cursor-pointer"
                    >
                      Refresh
                    </button>
                  </div>
                </div>
              </div>

              {aspirantTab === "enrolled" ? (
                <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
                  {/* Mobile Touch Cards (sm:hidden) */}
                  <div className="sm:hidden divide-y divide-slate-100">
                    {enrollmentsLoading && studentEnrollments.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500 font-bold">
                        Loading student enrollments...
                      </div>
                    ) : enrollmentsError && studentEnrollments.length === 0 ? (
                      <div className="p-8 text-center text-xs text-red-600 font-bold">
                        {enrollmentsError}
                      </div>
                    ) : filteredStudentEnrollments.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400">
                        No enrolled students match your filter.
                      </div>
                    ) : (
                      filteredStudentEnrollments.map((group) => (
                        <div key={group.studentId} className="p-3.5 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{group.studentName}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {group.studentPhone || group.studentEmail}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-[10px] shrink-0">
                              {group.totalEnrolled} Test{group.totalEnrolled !== 1 ? "s" : ""}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-slate-500 truncate">
                              {group.tests[0]?.mockTestTitle}
                            </span>
                            <AdminActionButtons
                              onView={() => setViewingStudentId(group.studentId)}
                              itemLabel={`${group.studentName}'s Enrolled Tests`}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Desktop Table (hidden sm:block) */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                        <tr>
                          <th className="py-2.5 px-3 whitespace-nowrap">Student ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Student &amp; Contact</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Target Exam</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Enrolled Tests</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Last Enrolled</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {enrollmentsLoading && studentEnrollments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-slate-500 font-bold">
                              Loading student enrollments...
                            </td>
                          </tr>
                        ) : enrollmentsError && studentEnrollments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-red-600 font-bold">
                              {enrollmentsError}
                            </td>
                          </tr>
                        ) : filteredStudentEnrollments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-slate-400">
                              <div className="font-bold text-slate-600 text-sm">
                                {studentEnrollments.length === 0
                                  ? "No Student Enrollments Recorded Yet"
                                  : "No Enrolled Students Match Your Filter"}
                              </div>
                              <p className="text-xs mt-1">
                                When students click &ldquo;Enroll Test&rdquo; on their dashboard, their enrollments appear here automatically.
                              </p>
                            </td>
                          </tr>
                        ) : (
                          filteredStudentEnrollments.map((group) => (
                            <tr key={group.studentId} className="hover:bg-red-50/20 transition">
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-400 whitespace-nowrap">
                                #STU-{group.studentId}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900">{group.studentName}</span>
                                  <span className="text-[11px] text-slate-500">
                                    ({group.studentPhone || group.studentEmail})
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                                  {group.targetExam || "General"}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-black text-[10px]">
                                    {group.totalEnrolled} Test{group.totalEnrolled !== 1 ? "s" : ""}
                                  </span>
                                  <span
                                    title={group.tests.map((t) => t.mockTestTitle).join(", ")}
                                    className="text-[11px] text-slate-600 font-medium truncate max-w-[200px]"
                                  >
                                    {group.tests[0]?.mockTestTitle}
                                    {group.tests.length > 1 ? ` +${group.tests.length - 1} more` : ""}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 font-medium">
                                {new Date(group.lastEnrolledAt).toLocaleDateString()}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <AdminActionButtons
                                  onView={() => setViewingStudentId(group.studentId)}
                                  itemLabel={`${group.studentName}'s Enrolled Tests`}
                                />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
                  {/* Mobile Touch Cards for Registered Accounts */}
                  <div className="sm:hidden divide-y divide-slate-100">
                    {filteredRegisteredStudents.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400">
                        No registered student accounts match your filter.
                      </div>
                    ) : (
                      filteredRegisteredStudents.map((stu) => (
                        <div key={stu.studentId} className="p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{stu.studentName}</div>
                              <div className="text-[11px] text-slate-500 truncate">{stu.studentEmail}</div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                                stu.isProfileCompleted
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}
                            >
                              {stu.isProfileCompleted ? "Verified" : "Incomplete"}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                            <span>{stu.targetExam || "General"}</span>
                            <span>&bull;</span>
                            <span>{stu.enrolledCount} Enrolled</span>
                            <span>&bull;</span>
                            <span>{stu.attemptCount} Attempts</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Desktop Table for All Registered Students */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                        <tr>
                          <th className="py-2.5 px-3 whitespace-nowrap">Student ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Student Details</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Phone / Location</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Target Exam</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Activity</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-right">Profile</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRegisteredStudents.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-slate-400">
                              No registered student accounts match your filter.
                            </td>
                          </tr>
                        ) : (
                          filteredRegisteredStudents.map((stu) => (
                            <tr key={stu.studentId} className="hover:bg-red-50/20 transition">
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-400 whitespace-nowrap">
                                #STU-{stu.studentId}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="font-bold text-slate-900">{stu.studentName}</div>
                                <div className="text-[11px] text-slate-500">{stu.studentEmail}</div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                                <div>{stu.studentPhone || "—"}</div>
                                {stu.location && (
                                  <div className="text-[10px] text-slate-400">{stu.location}</div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                                  {stu.targetExam || "General"}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className="font-bold text-slate-800">{stu.enrolledCount} Enrolled</span>
                                <span className="text-slate-300 mx-1.5">&bull;</span>
                                <span className="font-semibold text-emerald-700">{stu.attemptCount} Attempts</span>
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    stu.isProfileCompleted
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : "bg-amber-50 text-amber-700 border-amber-200"
                                  }`}
                                >
                                  {stu.isProfileCompleted ? "Verified" : "Incomplete"}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

      {/* =========================================================================
          MODAL: CREATE NEW MOCK TEST (Clean rounded-lg border radius)
      ========================================================================== */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-lg w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-600"></span>
                <h3 className="text-base font-black text-slate-900">
                  Publish New Mock Test Series
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-red-600 font-bold text-lg transition cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateMockTest} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Mock Test Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., SSC CGL 2026 Tier-1 : Mega All India Mock 03"
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Exam Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 bg-white font-medium"
                  >
                    <option value="SSC">SSC</option>
                    <option value="Railway">Railway</option>
                    <option value="Banking">Banking</option>
                    <option value="Teaching">Teaching</option>
                    <option value="Defense">Defense</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Target Exam Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newExamName}
                    onChange={(e) => setNewExamName(e.target.value)}
                    placeholder="e.g. SSC CGL 2026"
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Questions
                  </label>
                  <input
                    type="number"
                    value={newQuestions}
                    onChange={(e) => setNewQuestions(Number(e.target.value))}
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Duration (Mins)
                  </label>
                  <input
                    type="number"
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Total Marks
                  </label>
                  <input
                    type="number"
                    value={newTotalMarks}
                    onChange={(e) => setNewTotalMarks(Number(e.target.value))}
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Negative Penalty per wrong answer
                </label>
                <input
                  type="text"
                  value={newNegativeMark}
                  onChange={(e) => setNewNegativeMark(e.target.value)}
                  placeholder="e.g., 0.50 marks"
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                />
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-1.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newIsFree}
                    onChange={(e) => setNewIsFree(e.target.checked)}
                    className="w-4 h-4 accent-red-600 rounded"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Make this mock test FREE for all aspirants
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Uncheck to require Pro Pass upgrade.
                    </span>
                  </div>
                </label>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-3.5 py-2 rounded-md border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shadow-2xs"
                >
                  Publish Test Series
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: VIEW ALL ENROLLED TESTS FOR ONE STUDENT (Clean rounded-lg)
      ========================================================================== */}
      {viewingStudentGroup && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[88vh] flex flex-col shadow-xl border border-red-100 animate-in fade-in zoom-in-95 duration-150 text-xs">
            <div className="flex items-start justify-between px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0 gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono font-black text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                    #STU-{viewingStudentGroup.studentId}
                  </span>
                  <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {viewingStudentGroup.targetExam || "General"}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    {viewingStudentGroup.totalEnrolled} Test{viewingStudentGroup.totalEnrolled !== 1 ? "s" : ""} Enrolled
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900 mt-1.5">
                  {viewingStudentGroup.studentName}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {viewingStudentGroup.studentEmail}
                  {viewingStudentGroup.studentPhone ? ` • ${viewingStudentGroup.studentPhone}` : ""}
                  {viewingStudentGroup.location ? ` • ${viewingStudentGroup.location}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingStudentId(null)}
                className="text-slate-400 hover:text-red-600 font-bold text-lg cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-2.5 overflow-y-auto flex-1">
              {viewingStudentGroup.tests.map((item, idx) => (
                <div
                  key={item.enrollmentId}
                  className="p-3.5 rounded-md border border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-black text-[10px]">
                        #{idx + 1}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                        {item.categoryCode}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        Enrolled: {new Date(item.enrolledAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 text-xs mt-1 truncate">
                      {item.mockTestTitle}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-1">
                      <span>{item.totalQuestions} Qs &bull; {item.totalMarks} Marks</span>
                      {item.latestScore !== null && item.latestScore !== undefined ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                          Attempted: {item.latestScore}/{item.totalMarks} ({item.latestAccuracy ?? 0}% Acc)
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-[10px]">
                          Enrolled &bull; Not Attempted Yet
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={removingEnrollmentId === item.enrollmentId}
                    onClick={() => void handleRemoveStudentEnrollment(item.enrollmentId)}
                    className="px-2.5 py-1 rounded border border-red-200 bg-red-50/70 hover:bg-red-600 hover:text-white text-red-600 font-bold text-[11px] transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {removingEnrollmentId === item.enrollmentId ? "Removing..." : "Unenroll"}
                  </button>
                </div>
              ))}
            </div>

            <div className="px-5 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/60 rounded-b-lg flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViewingStudentId(null)}
                className="px-4 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
