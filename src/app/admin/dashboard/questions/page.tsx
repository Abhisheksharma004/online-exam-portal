"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ToastProvider";
import { useAdmin, UiQuestionItem } from "@/context/AdminContext";
import { MockTest } from "@/types/exam";
import AdminActionButtons from "@/components/AdminActionButtons";
import { canDeleteQuestions, getAdminRoleMeta, isFullDataAccess } from "@/lib/adminRbac";

const getOptionLabel = (idx: number) => String.fromCharCode(65 + idx);

function formatNegBadge(raw?: string): { hasNeg: boolean; text: string } {
  const val = (raw || "").trim();
  const isNone =
    !val || /^(no|none|nil|n\/a|0+(?:\.0+)?(?:\s*marks?)?|no\s+negative.*)$/i.test(val);
  return isNone ? { hasNeg: false, text: "No" } : { hasNeg: true, text: val };
}

export default function AdminQuestionsPage() {
  const router = useRouter();
  const {
    adminUser,
    examCategories,
    testsList,
    testsLoading,
    uiQuestions,
    questionsLoading,
    questionsError,
    refreshQuestions,
    deleteTestQuestionsBulk,
    deleteUiQuestion,
  } = useAdmin();
  const fullDataAccess = adminUser ? isFullDataAccess(adminUser) : true;
  const allowDeleteQuestions = canDeleteQuestions(adminUser?.role, adminUser?.permissions);

  // Filter Bar State
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL"); // ALL | COMPLETED | PARTIAL | EMPTY
  const [filterCreator, setFilterCreator] = useState("ALL");

  const creatorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of testsList) {
      if (t.createdBy && t.createdByName) {
        const key = String(t.createdBy);
        const roleLabel = t.createdByRole ? ` (${getAdminRoleMeta(t.createdByRole).label})` : "";
        map.set(key, `${t.createdByName}${roleLabel}`);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [testsList]);

  // View Mock Test Questions Modal State
  const [viewingTest, setViewingTest] = useState<MockTest | null>(null);
  const [modalSectionFilter, setModalSectionFilter] = useState("ALL");
  const [modalSearchQuery, setModalSearchQuery] = useState("");
  const [deletingTestId, setDeletingTestId] = useState<string | null>(null);

  // Group saved questions by mockTestId
  const questionsByTestMap = useMemo(() => {
    const map = new Map<string, UiQuestionItem[]>();
    for (const q of uiQuestions) {
      const key = String(q.mockTestId);
      const list = map.get(key) || [];
      list.push(q);
      map.set(key, list);
    }
    return map;
  }, [uiQuestions]);

  // Build Mock Test summary rows (only show Mock Tests that have saved questions)
  const filteredMockTests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return testsList.filter((t) => {
      const testKey = String(t.dbId ?? t.id);
      const testQuestions = questionsByTestMap.get(testKey) || [];
      const savedCount = testQuestions.length;
      if (savedCount === 0) return false;

      const targetCount = Math.max(0, Number(t.questions) || 0);

      const matchesCategory =
        filterCategory === "ALL" || t.category === filterCategory;
      if (!matchesCategory) return false;

      if (filterStatus === "COMPLETED" && savedCount < targetCount) {
        return false;
      }
      if (filterStatus === "PARTIAL" && savedCount >= targetCount) {
        return false;
      }

      if (filterCreator !== "ALL") {
        if (filterCreator === "legacy" && t.createdBy) return false;
        if (filterCreator !== "legacy" && String(t.createdBy || "") !== filterCreator) {
          return false;
        }
      }

      if (!query) return true;
      const sectionNames = (t.sections || []).map((s) => s.name).join(" ").toLowerCase();
      return (
        t.title.toLowerCase().includes(query) ||
        t.category.toLowerCase().includes(query) ||
        t.examName.toLowerCase().includes(query) ||
        (t.createdByName || "").toLowerCase().includes(query) ||
        sectionNames.includes(query)
      );
    });
  }, [testsList, questionsByTestMap, filterCategory, filterStatus, filterCreator, searchQuery]);

  const testsWithQuestionsCount = useMemo(
    () =>
      testsList.filter(
        (t) => (questionsByTestMap.get(String(t.dbId ?? t.id)) || []).length > 0
      ).length,
    [testsList, questionsByTestMap]
  );

  const bilingualCount = useMemo(
    () =>
      uiQuestions.filter(
        (q) => q.languages.includes("English") && q.languages.includes("Hindi")
      ).length,
    [uiQuestions]
  );

  const handleClearTestQuestions = async (test: MockTest, savedCount: number) => {
    const testKey = String(test.dbId ?? test.id);
    if (savedCount === 0) {
      toast.error(`"${test.title}" has no saved questions to delete.`);
      return;
    }
    if (
      !confirm(
        `Delete all ${savedCount} saved question(s) for "${test.title}"? (Mock test itself will remain.)`
      )
    ) {
      return;
    }

    setDeletingTestId(testKey);
    try {
      await deleteTestQuestionsBulk(testKey);
      toast.success(`Cleared ${savedCount} question(s) from "${test.title}".`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete questions.");
    } finally {
      setDeletingTestId(null);
    }
  };

  const handleDeleteSingleQuestion = async (item: UiQuestionItem) => {
    if (!confirm(`Delete Question #Q-${item.id}?`)) return;
    try {
      await deleteUiQuestion(item.id);
      toast.success(`Question #Q-${item.id} deleted from database.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete question.");
    }
  };

  const viewingTestQuestions = useMemo(() => {
    if (!viewingTest) return [];
    const list = questionsByTestMap.get(String(viewingTest.dbId ?? viewingTest.id)) || [];
    const q = modalSearchQuery.trim().toLowerCase();
    return list.filter((item) => {
      const matchSec =
        modalSectionFilter === "ALL" || item.sectionName === modalSectionFilter;
      const matchQ =
        !q ||
        item.questionEn.toLowerCase().includes(q) ||
        item.questionHi.toLowerCase().includes(q);
      return matchSec && matchQ;
    });
  }, [viewingTest, questionsByTestMap, modalSectionFilter, modalSearchQuery]);

  const isLoadingInitial = (testsLoading || questionsLoading) && testsList.length === 0;

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Header Title & CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Question Bank &amp; Mock Test Questions
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage questions grouped by Mock Test — click View to inspect questions or Edit to add/import CSV questions.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {adminUser && !fullDataAccess && (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              Own Data Only
            </span>
          )}
          <Link
            href="/admin/dashboard/questions/new"
            className="px-3.5 py-2 rounded-md bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            <span>Add New Question</span>
          </Link>
        </div>
      </div>

      {/* 4 Core KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Total Questions</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{uiQuestions.length} Qs</div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Live Question Bank</span>
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Mock Tests Configured</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{testsList.length} Series</div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            {testsWithQuestionsCount} test{testsWithQuestionsCount !== 1 ? "s" : ""} with questions
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Exam Categories</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {examCategories.length} Streams
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1">
            Live DB categories
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Bilingual Questions</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-red-600 mt-2">{bilingualCount} Qs</div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            English &amp; Hindi supported
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
        <div className="relative lg:col-span-5">
          <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search mock test, category, or section..."
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear question search"
              className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
            >
              ✕
            </button>
          )}
        </div>

        <div className={fullDataAccess && creatorOptions.length > 0 ? "lg:col-span-3" : "lg:col-span-4"}>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="w-full bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
          >
            <option value="ALL">All Categories</option>
            {examCategories.map((cat) => (
              <option key={cat.id} value={cat.code}>
                {cat.code} ({cat.name})
              </option>
            ))}
          </select>
        </div>

        <div className={fullDataAccess && creatorOptions.length > 0 ? "lg:col-span-2" : "lg:col-span-3"}>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
          >
            <option value="ALL">All Status</option>
            <option value="COMPLETED">Ready (All Qs Added)</option>
            <option value="PARTIAL">In Progress (Partial Qs)</option>
          </select>
        </div>

        {fullDataAccess && creatorOptions.length > 0 && (
          <div className="lg:col-span-2">
            <select
              value={filterCreator}
              onChange={(e) => setFilterCreator(e.target.value)}
              className="w-full bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
            >
              <option value="ALL">All Creators</option>
              {creatorOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
              <option value="legacy">System / Legacy</option>
            </select>
          </div>
        )}
      </div>

      {/* Mock Test-Based Question Bank Table (Compact Single Rows) */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Test ID</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Category &amp; Mock Test</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Sections</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Questions Saved</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Marks &amp; Negative</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Languages</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoadingInitial ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 font-bold">
                    Loading mock tests and questions...
                  </td>
                </tr>
              ) : questionsError && uiQuestions.length === 0 && testsList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-red-600 space-y-2">
                    <div className="font-bold">{questionsError}</div>
                    <button
                      type="button"
                      onClick={() => void refreshQuestions(false)}
                      className="px-3 py-1.5 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-xs cursor-pointer"
                    >
                      Retry Sync
                    </button>
                  </td>
                </tr>
              ) : filteredMockTests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="space-y-1.5 max-w-md mx-auto">
                      <div className="font-bold text-slate-600 text-sm">
                        {testsWithQuestionsCount === 0
                          ? "No Questions Added to Any Mock Test Yet"
                          : "No Mock Tests Match Your Filter"}
                      </div>
                      <p className="text-xs text-slate-400">
                        {testsWithQuestionsCount === 0
                          ? 'Click "Add New Question" to add or import questions for a mock test.'
                          : "Try clearing the search query or status filter."}
                      </p>
                      {testsWithQuestionsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery("");
                            setFilterCategory("ALL");
                            setFilterStatus("ALL");
                          }}
                          className="mt-2 px-3 py-1.5 rounded bg-slate-900 text-white font-bold text-xs cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredMockTests.map((t) => {
                  const testKey = String(t.dbId ?? t.id);
                  const testQuestions = questionsByTestMap.get(testKey) || [];
                  const savedCount = testQuestions.length;
                  const targetCount = Math.max(0, Number(t.questions) || 0);
                  const isComplete = savedCount > 0 && savedCount >= targetCount;
                  const isPartial = savedCount > 0 && savedCount < targetCount;
                  const negInfo = formatNegBadge(t.negativeMarking);
                  const sectionSummary = (t.sections || [])
                    .map((s) => `${s.name} (${s.questions} Qs)`)
                    .join(", ");

                  return (
                    <tr key={testKey} className="hover:bg-red-50/20 transition">
                      <td className="py-2 px-3 font-mono font-bold text-slate-400 whitespace-nowrap">
                        #MT-{t.dbId ?? t.id}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2 max-w-sm">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px] shrink-0">
                            {t.category}
                          </span>
                          <div className="min-w-0">
                            <div
                              title={`${t.title} (${t.examName})`}
                              className="font-bold text-slate-900 truncate"
                            >
                              {t.title}
                            </div>
                            {t.createdByName && (
                              <div className="text-[10px] text-slate-500 truncate">
                                By {t.createdByName}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          title={sectionSummary || "No sections"}
                          className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]"
                        >
                          {t.sections?.length || 0} Section{(t.sections?.length || 0) !== 1 ? "s" : ""}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded font-black text-[10px] border ${
                            isComplete
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : isPartial
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          {savedCount} / {targetCount} Qs
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-bold text-slate-700">
                        <span>{t.totalMarks} Marks</span>
                        <span className="text-slate-300 mx-1.5">&bull;</span>
                        <span className={negInfo.hasNeg ? "text-red-600" : "text-emerald-700"}>
                          {negInfo.hasNeg ? `Neg: ${negInfo.text}` : "No Negative"}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600 font-semibold">
                        {t.languages.join(" / ")}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <AdminActionButtons
                          onView={() => {
                            setViewingTest(t);
                            setModalSectionFilter("ALL");
                            setModalSearchQuery("");
                          }}
                          onEdit={() =>
                            router.push(`/admin/dashboard/questions/new?testId=${testKey}`)
                          }
                          onDelete={
                            allowDeleteQuestions
                              ? () => void handleClearTestQuestions(t, savedCount)
                              : undefined
                          }
                          isDeleting={deletingTestId === testKey}
                          itemLabel={`${t.title} Questions`}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: VIEW ALL QUESTIONS FOR A MOCK TEST */}
      {viewingTest && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col shadow-xl border border-red-100 animate-in fade-in zoom-in-95 duration-150 text-xs">
            {/* Modal Header */}
            <div className="flex items-start justify-between px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0 gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                    #MT-{viewingTest.dbId ?? viewingTest.id}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {viewingTest.category}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    {(questionsByTestMap.get(String(viewingTest.dbId ?? viewingTest.id)) || []).length} / {viewingTest.questions} Qs Saved
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 mt-1.5 truncate">
                  {viewingTest.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setViewingTest(null)}
                className="text-slate-400 hover:text-red-600 text-lg font-bold transition cursor-pointer shrink-0"
              >
                &times;
              </button>
            </div>

            {/* Modal Section Tabs + Search */}
            <div className="px-5 sm:px-6 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setModalSectionFilter("ALL")}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold border transition cursor-pointer ${
                    modalSectionFilter === "ALL"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-white text-slate-700 border-slate-200 hover:border-red-300"
                  }`}
                >
                  All Sections
                </button>
                {(viewingTest.sections || []).map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setModalSectionFilter(sec.name)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold border transition cursor-pointer ${
                      modalSectionFilter === sec.name
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-white text-slate-700 border-slate-200 hover:border-red-300"
                    }`}
                  >
                    {sec.name} ({sec.questions})
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={modalSearchQuery}
                onChange={(e) => setModalSearchQuery(e.target.value)}
                placeholder="Search inside questions..."
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500 text-[11px] w-full sm:w-56"
              />
            </div>

            {/* Questions List Body */}
            <div className="p-5 sm:p-6 space-y-3 overflow-y-auto flex-1">
              {viewingTestQuestions.length === 0 ? (
                <div className="py-10 text-center space-y-2 text-slate-400">
                  <div className="font-bold text-slate-600 text-sm">
                    No Saved Questions Found
                  </div>
                  <p className="text-xs">
                    Click &ldquo;Edit / Import Questions&rdquo; below to add or import questions for this Mock Test.
                  </p>
                </div>
              ) : (
                viewingTestQuestions.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-md border border-slate-200 bg-slate-50/40 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white font-black text-[10px]">
                          Q{item.slotIndex !== undefined ? item.slotIndex + 1 : idx + 1}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                          {item.sectionName}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          #Q-{item.id}
                        </span>
                      </div>
                      {allowDeleteQuestions && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteSingleQuestion(item)}
                          className="px-2 py-0.5 rounded border border-red-200 bg-red-50/70 hover:bg-red-600 hover:text-white text-red-600 font-bold text-[10px] transition cursor-pointer shrink-0"
                        >
                          Delete
                        </button>
                      )}
                    </div>

                    <p className="font-bold text-slate-900 text-xs leading-relaxed">
                      {item.questionEn}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {item.optionsEn.map((optText, optIdx) => {
                        const label = getOptionLabel(optIdx);
                        const isCorrect = item.correctOption === optIdx;
                        return (
                          <div
                            key={label}
                            className={`px-2.5 py-1.5 rounded border flex items-center gap-2 ${
                              isCorrect
                                ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-bold"
                                : "bg-white border-slate-200 text-slate-700"
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded text-[10px] font-black flex items-center justify-center shrink-0 ${
                                isCorrect
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {label}
                            </span>
                            <span className="truncate">{optText || "—"}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 rounded-b-lg flex flex-wrap items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const testKey = String(viewingTest.dbId ?? viewingTest.id);
                  const qs = questionsByTestMap.get(testKey) || [];
                  const blob = new Blob([JSON.stringify(qs, null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `questions-test-${testKey}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success(`Exported ${qs.length} questions as JSON.`);
                }}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold cursor-pointer"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  const testKey = String(viewingTest.dbId ?? viewingTest.id);
                  setViewingTest(null);
                  router.push(`/admin/dashboard/questions/new?testId=${testKey}`);
                }}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shadow-xs transition"
              >
                Edit / Import Questions
              </button>
              <button
                type="button"
                onClick={() => setViewingTest(null)}
                className="px-4 py-2 rounded-md border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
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
