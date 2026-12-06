"use client";

import React, { useState, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ToastProvider";
import { MockTest, TestSection } from "@/types/exam";
import { useAdmin } from "@/context/AdminContext";
import AdminActionButtons from "@/components/AdminActionButtons";
import { canDeleteMockTests, getAdminRoleMeta, isFullDataAccess } from "@/lib/adminRbac";

const createDefaultSections = (): TestSection[] => [
  {
    id: "sec-default-1",
    name: "General Intelligence & Reasoning",
    questions: 25,
    durationMinutes: 15,
  },
  {
    id: "sec-default-2",
    name: "Quantitative Aptitude",
    questions: 25,
    durationMinutes: 20,
  },
];

export default function AdminMockTestsPage() {
  const router = useRouter();
  const {
    adminUser,
    testsList,
    testsLoading,
    testsError,
    refreshMockTests,
    createMockTest,
    updateMockTest,
    deleteMockTest,
    examCategories,
  } = useAdmin();
  const fullDataAccess = adminUser ? isFullDataAccess(adminUser) : true;
  const allowDeleteTests = canDeleteMockTests(adminUser?.role, adminUser?.permissions);
  const sectionCounterRef = useRef(3);

  // Mock Tests Filter State
  const [testSearch, setTestSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedTier, setSelectedTier] = useState<"ALL" | "free" | "paid">("ALL");
  const [selectedCreator, setSelectedCreator] = useState("ALL");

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

  // Create Mock Test Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newExamName, setNewExamName] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newSections, setNewSections] = useState<TestSection[]>(createDefaultSections);
  const [newTotalMarks, setNewTotalMarks] = useState(100);
  const [newNegativeMark, setNewNegativeMark] = useState("0.50 marks");
  const [newLanguages, setNewLanguages] = useState<string[]>(["English", "Hindi"]);
  const [newIsFree, setNewIsFree] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // View & Edit Modal State
  const [viewingTest, setViewingTest] = useState<MockTest | null>(null);
  const [editingTest, setEditingTest] = useState<MockTest | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Ensure active category matches live DB categories list
  const effectiveNewCategory = examCategories.some((c) => c.code === newCategory)
    ? newCategory
    : examCategories[0]?.code || "General";

  // Live auto-calculated totals based on sections
  const computedTotalQuestions = newSections.reduce(
    (sum, sec) => sum + (Number(sec.questions) || 0),
    0
  );
  const computedTotalDuration = newSections.reduce(
    (sum, sec) => sum + (Number(sec.durationMinutes) || 0),
    0
  );

  // Edit modal computed totals
  const editSections = editingTest?.sections || [];
  const editTotalQuestions = editSections.reduce(
    (sum, sec) => sum + (Number(sec.questions) || 0),
    0
  );
  const editTotalDuration = editSections.reduce(
    (sum, sec) => sum + (Number(sec.durationMinutes) || 0),
    0
  );

  // Section Builder Helpers (Create Form)
  const handleAddSection = () => {
    const nextNum = sectionCounterRef.current++;
    setNewSections((prev) => [
      ...prev,
      {
        id: `sec-custom-${nextNum}`,
        name: "",
        questions: 25,
        durationMinutes: 15,
      },
    ]);
  };

  const handleUpdateSection = (
    secId: string,
    field: "name" | "questions" | "durationMinutes",
    value: string | number
  ) => {
    setNewSections((prev) =>
      prev.map((sec) =>
        sec.id === secId
          ? {
              ...sec,
              [field]: field === "name" ? String(value) : Math.max(0, Number(value) || 0),
            }
          : sec
      )
    );
  };

  const handleRemoveSection = (secId: string) => {
    if (newSections.length <= 1) return;
    setNewSections((prev) => prev.filter((sec) => sec.id !== secId));
  };

  // Section Builder Helpers (Edit Modal)
  const handleAddEditSection = () => {
    if (!editingTest) return;
    const nextNum = sectionCounterRef.current++;
    setEditingTest({
      ...editingTest,
      sections: [
        ...(editingTest.sections || []),
        {
          id: `sec-edit-${nextNum}`,
          name: "",
          questions: 25,
          durationMinutes: 15,
        },
      ],
    });
  };

  const handleUpdateEditSection = (
    secId: string,
    field: "name" | "questions" | "durationMinutes",
    value: string | number
  ) => {
    if (!editingTest) return;
    setEditingTest({
      ...editingTest,
      sections: (editingTest.sections || []).map((sec) =>
        sec.id === secId
          ? {
              ...sec,
              [field]: field === "name" ? String(value) : Math.max(0, Number(value) || 0),
            }
          : sec
      ),
    });
  };

  const handleRemoveEditSection = (secId: string) => {
    if (!editingTest || (editingTest.sections?.length || 0) <= 1) return;
    setEditingTest({
      ...editingTest,
      sections: (editingTest.sections || []).filter((sec) => sec.id !== secId),
    });
  };

  const resetCreateForm = () => {
    setNewTitle("");
    setNewExamName("");
    setNewSections(createDefaultSections());
    setNewTotalMarks(100);
    setNewNegativeMark("0.50 marks");
    setNewLanguages(["English", "Hindi"]);
    setNewIsFree(true);
  };

  const handleCloneTest = (test: MockTest) => {
    setNewCategory(test.category);
    setNewExamName(test.examName);
    setNewTitle(`${test.title} (Copy)`);
    setNewSections(
      (test.sections && test.sections.length > 0
        ? test.sections
        : createDefaultSections()
      ).map((s, idx) => ({
        id: `sec-clone-${sectionCounterRef.current++}-${idx}`,
        name: s.name,
        questions: s.questions,
        durationMinutes: s.durationMinutes,
      }))
    );
    setNewTotalMarks(test.totalMarks);
    setNewNegativeMark(test.negativeMarking || "0.50 marks");
    setNewLanguages(
      test.languages && test.languages.length > 0 ? [...test.languages] : ["English", "Hindi"]
    );
    setNewIsFree(test.isFree);
    setIsCreateModalOpen(true);
  };

  const toggleLanguage = (current: string[], lang: string): string[] => {
    if (current.includes(lang)) {
      if (current.length === 1) return current; // Require at least 1 language
      return current.filter((l) => l !== lang);
    }
    return [...current, lang];
  };

  // Handle Create Mock Test (Persisted to MySQL)
  const handleCreateMockTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.error("Please enter a mock test name.");
      return;
    }

    if (newLanguages.length === 0) {
      toast.error("Please select at least one question language.");
      return;
    }

    const hasInvalidSection = newSections.some(
      (s) => !s.name.trim() || s.questions <= 0 || s.durationMinutes <= 0
    );
    if (hasInvalidSection) {
      toast.error("Please enter a valid name, questions (>0), and time (>0) for every section.");
      return;
    }

    setIsSaving(true);
    try {
      const created = await createMockTest({
        title: newTitle.trim(),
        category: effectiveNewCategory,
        examName: newExamName.trim() || effectiveNewCategory,
        sections: newSections.map((s) => ({
          name: s.name.trim(),
          questions: Number(s.questions),
          durationMinutes: Number(s.durationMinutes),
        })),
        totalMarks: Number(newTotalMarks) || computedTotalQuestions * 2,
        negativeMarking: newNegativeMark.trim() || "0.50 marks",
        languages: newLanguages,
        isFree: newIsFree,
      });

      setIsCreateModalOpen(false);
      resetCreateForm();
      toast.success(
        `"${created.title}" created (${created.sections?.length || 0} sections)!`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save mock test.");
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Update Mock Test (Persisted to MySQL)
  const handleSaveEditedTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTest || !editingTest.dbId) return;

    const currentSections = editingTest.sections || [];
    if (
      currentSections.length === 0 ||
      currentSections.some((s) => !s.name.trim() || s.questions <= 0 || s.durationMinutes <= 0)
    ) {
      toast.error("Every section must have a valid name, questions > 0, and duration > 0.");
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateMockTest(editingTest.dbId, {
        title: editingTest.title.trim(),
        category: editingTest.category,
        examName: editingTest.examName.trim() || editingTest.category,
        sections: currentSections.map((s) => ({
          name: s.name.trim(),
          questions: Number(s.questions),
          durationMinutes: Number(s.durationMinutes),
        })),
        totalMarks: Number(editingTest.totalMarks) || editTotalQuestions * 2,
        negativeMarking: editingTest.negativeMarking || "0.50 marks",
        languages: editingTest.languages && editingTest.languages.length > 0 ? editingTest.languages : ["English", "Hindi"],
        isFree: editingTest.isFree,
      });

      setEditingTest(null);
      toast.success(`Updated "${updated.title}" in database!`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update mock test.");
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Delete Test (Persisted to MySQL)
  const handleDeleteTest = async (test: MockTest) => {
    if (!test.dbId) return;
    if (!confirm(`Are you sure you want to delete "${test.title}" from database?`)) {
      return;
    }

    setDeletingId(test.dbId);
    try {
      await deleteMockTest(test.dbId);
      toast.success("Mock test deleted successfully.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete mock test.");
    } finally {
      setDeletingId(null);
    }
  };

  // Filtered Tests
  const filteredTests = testsList.filter((t) => {
    const matchesCategory = selectedCategory === "ALL" || t.category === selectedCategory;
    const matchesTier =
      selectedTier === "ALL" ||
      (selectedTier === "free" && t.isFree) ||
      (selectedTier === "paid" && !t.isFree);
    const matchesCreator =
      selectedCreator === "ALL" ||
      (selectedCreator === "legacy" ? !t.createdBy : String(t.createdBy || "") === selectedCreator);
    const q = testSearch.toLowerCase();
    const matchesQuery =
      t.title.toLowerCase().includes(q) ||
      t.examName.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      (t.createdByName || "").toLowerCase().includes(q) ||
      (t.sections || []).some((s) => s.name.toLowerCase().includes(q));
    return matchesCategory && matchesTier && matchesCreator && matchesQuery;
  });

  const freeCount = testsList.filter((t) => t.isFree).length;
  const paidCount = testsList.filter((t) => !t.isFree).length;
  const totalSectionsCount = testsList.reduce(
    (sum, t) => sum + (t.sections?.length || 0),
    0
  );
  const totalQuestionsSum = testsList.reduce((sum, t) => sum + (t.questions || 0), 0);

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Header Title & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Mock Test Series Catalog
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, edit, and configure sectional timing for mock tests.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {adminUser && !fullDataAccess && (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              Own Data Only
            </span>
          )}
          <button
            type="button"
            onClick={() => void refreshMockTests(false)}
            disabled={testsLoading}
            className="p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer disabled:opacity-50"
            title="Refresh Real-Time Data"
            aria-label="Refresh Mock Tests"
          >
            <svg
              className={`w-4 h-4 ${testsLoading ? "animate-spin text-red-600" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="px-3.5 py-2 rounded-md bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            <span>Create New Mock Test</span>
          </button>
        </div>
      </div>

      {/* Database Error Banner */}
      {testsError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs">
          <div className="text-red-700 font-semibold">
            Database Error: {testsError}
          </div>
          <button
            type="button"
            onClick={() => void refreshMockTests(false)}
            className="px-2.5 py-1 rounded bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer shrink-0"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* 4 Core KPI Cards (100% Real-Time Database Metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Total Test Series</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {testsLoading && testsList.length === 0 ? "..." : `${testsList.length} Series`}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Live Published Catalog</span>
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Configured Sections</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {testsLoading && testsList.length === 0 ? "..." : `${totalSectionsCount} Sections`}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1">
            Sectional Qs &amp; Timers
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Access Distribution</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {testsLoading && testsList.length === 0 ? "..." : `${freeCount} Free`}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            Pro Pass Required: <span className="font-bold text-slate-800">{paidCount}</span>
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Total Questions</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-red-600 mt-2">
            {testsLoading && testsList.length === 0 ? "..." : totalQuestionsSum.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1">
            Calculated from sections
          </div>
        </div>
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
            placeholder="Search by mock test name, exam, category, or section..."
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
          />
          {testSearch && (
            <button
              type="button"
              onClick={() => setTestSearch("")}
              aria-label="Clear mock tests search"
              className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <div className="flex items-center gap-1.5">
            {["ALL", ...examCategories.map((c) => c.code)].map((cat) => (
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

          <div className="border-l border-slate-200 pl-2 ml-1 shrink-0 flex items-center gap-2">
            <select
              value={selectedTier}
              onChange={(e) => setSelectedTier(e.target.value as "ALL" | "free" | "paid")}
              className="bg-slate-100 text-slate-700 text-xs font-bold py-1 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
            >
              <option value="ALL">All Tiers</option>
              <option value="free">Free Starter</option>
              <option value="paid">Pro Pass</option>
            </select>

            {fullDataAccess && creatorOptions.length > 0 && (
              <select
                value={selectedCreator}
                onChange={(e) => setSelectedCreator(e.target.value)}
                className="bg-slate-100 text-slate-700 text-xs font-bold py-1 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer max-w-[190px]"
              >
                <option value="ALL">All Creators</option>
                {creatorOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
                <option value="legacy">System / Legacy</option>
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Test Catalog Table & Mobile Cards */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        {/* Mobile Touch Cards (sm:hidden) */}
        <div className="sm:hidden divide-y divide-slate-100">
          {testsLoading && testsList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Loading live mock test series...
            </div>
          ) : filteredTests.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 space-y-2">
              <div>
                {testsList.length === 0
                  ? 'No mock test series stored yet. Tap "Create New Mock Test".'
                  : "No mock test series match your filter."}
              </div>
              {testsList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTestSearch("");
                    setSelectedCategory("ALL");
                    setSelectedTier("ALL");
                  }}
                  className="px-3 py-1.5 rounded bg-slate-900 text-white font-bold text-xs cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            filteredTests.map((test) => {
              const sections = test.sections || [];
              const savedQs = test.savedQuestionsCount ?? 0;
              const isQsReady = savedQs >= (test.questions || 0) && savedQs > 0;
              const targetTestKey = String(test.dbId ?? test.id);
              return (
                <div key={`m-${test.dbId || test.id}`} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                        {test.category} &bull; {test.examName}
                      </span>
                      <div className="font-bold text-slate-900 mt-1 line-clamp-2">{test.title}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-black text-[10px] border shrink-0 ${
                        isQsReady
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : savedQs > 0
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-slate-50 text-slate-500 border-slate-200"
                      }`}
                    >
                      {savedQs}/{test.questions} Qs
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                    <span>{sections.length} Sections</span>
                    <span>&bull;</span>
                    <span>{test.durationMinutes}m</span>
                    <span>&bull;</span>
                    <span>{test.totalMarks} Marks</span>
                    {test.createdByName && (
                      <>
                        <span>&bull;</span>
                        <span className="text-slate-700 font-semibold">By {test.createdByName}</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center justify-end pt-1">
                    <AdminActionButtons
                      onManageQuestions={() =>
                        router.push(`/admin/dashboard/questions/new?testId=${targetTestKey}`)
                      }
                      onClone={() => handleCloneTest(test)}
                      onView={() => setViewingTest(test)}
                      onEdit={() => setEditingTest({ ...test, sections: [...sections] })}
                      onDelete={allowDeleteTests ? () => void handleDeleteTest(test) : undefined}
                      isDeleting={deletingId === test.dbId}
                      itemLabel={test.title}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (hidden sm:block) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Mock Test &amp; Exam</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Sections</th>
                <th className="py-3 px-4">Specs &amp; Readiness</th>
                <th className="py-3 px-4">Access Tier</th>
                <th className="py-3 px-4">Aspirants</th>
                <th className="py-3 px-4">Updated</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {testsLoading && testsList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Loading live mock test series...
                  </td>
                </tr>
              ) : filteredTests.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400 space-y-2">
                    <div>
                      {testsList.length === 0
                        ? 'No mock test series stored in the database yet. Click "Create New Mock Test" to publish one.'
                        : "No mock test series match your current search or filter."}
                    </div>
                    {testsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setTestSearch("");
                          setSelectedCategory("ALL");
                          setSelectedTier("ALL");
                        }}
                        className="px-3 py-1.5 rounded bg-slate-900 text-white font-bold text-xs cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredTests.map((test) => {
                  const sections = test.sections || [];
                  const savedQs = test.savedQuestionsCount ?? 0;
                  const isQsReady = savedQs >= (test.questions || 0) && savedQs > 0;
                  const targetTestKey = String(test.dbId ?? test.id);
                  return (
                    <tr key={test.dbId || test.id} className="hover:bg-red-50/20 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-400">
                        #{test.dbId ?? test.id}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 max-w-xs">
                        <div className="truncate">{test.title}</div>
                        <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                          Target: {test.examName}
                          {test.createdByName ? ` • By ${test.createdByName}` : ""}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                          {test.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewingTest(test)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[10px] border border-red-200 transition cursor-pointer"
                        >
                          <span>{sections.length} Section{sections.length !== 1 ? "s" : ""}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {test.questions} Qs &bull; {test.durationMinutes} Mins
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded font-black text-[10px] border ${
                              isQsReady
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : savedQs > 0
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-slate-50 text-slate-500 border-slate-200"
                            }`}
                            title="Saved questions in database vs configured total"
                          >
                            {savedQs}/{test.questions} Saved
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Marks: {test.totalMarks} &bull; Neg: {test.negativeMarking || "0.50 marks"}
                        </div>
                        <div className="text-[10px] text-red-600 font-semibold mt-0.5">
                          Lang: {(test.languages || ["English", "Hindi"]).join(" / ")}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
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
                      <td className="py-3 px-4 font-black text-slate-900 whitespace-nowrap">
                        {(test.participants || 0).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-500 whitespace-nowrap">
                        {test.updatedAt
                          ? new Date(test.updatedAt).toLocaleString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <AdminActionButtons
                          onManageQuestions={() =>
                            router.push(`/admin/dashboard/questions/new?testId=${targetTestKey}`)
                          }
                          onClone={() => handleCloneTest(test)}
                          onView={() => setViewingTest(test)}
                          onEdit={() => setEditingTest({ ...test, sections: [...sections] })}
                          onDelete={allowDeleteTests ? () => void handleDeleteTest(test) : undefined}
                          isDeleting={deletingId === test.dbId}
                          itemLabel={test.title}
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

      {/* MODAL: CREATE NEW MOCK TEST (Category -> Test Name -> Multi-Sections -> Auto Totals) */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl border border-red-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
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

            <form
              onSubmit={(e) => void handleCreateMockTest(e)}
              className="flex flex-col flex-1 min-h-0 text-xs"
            >
              <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                {/* 1. Exam Category & Target Exam */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      1. Exam Category *
                    </label>
                    <select
                      value={effectiveNewCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 bg-white font-medium cursor-pointer"
                    >
                      {examCategories.length === 0 ? (
                        <option value="General">General (Add categories first)</option>
                      ) : (
                        examCategories.map((cat) => (
                          <option key={cat.id} value={cat.code}>
                            {cat.code} ({cat.name})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Target Exam Name
                    </label>
                    <input
                      type="text"
                      value={newExamName}
                      onChange={(e) => setNewExamName(e.target.value)}
                      placeholder="e.g., SSC CGL 2026 / BPSC TRE 4.0"
                      className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                    />
                  </div>
                </div>

                {/* 2. Mock Test Name */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    2. Mock Test Name *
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

                {/* 3. Multi-Section Builder */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="font-bold text-slate-800 block">
                        3. Test Sections &amp; Sectional Timing *
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Total Questions &amp; Total Duration are automatically calculated from sections below.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddSection}
                      className="px-2.5 py-1.5 rounded-md bg-red-50 hover:bg-red-100 text-red-600 font-bold border border-red-200 transition cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      <span>+ Add Section</span>
                    </button>
                  </div>

                  <div className="hidden sm:grid grid-cols-12 gap-2 px-2.5 text-[10px] font-bold uppercase text-slate-400">
                    <div className="col-span-6">Section Name</div>
                    <div className="col-span-2">Questions</div>
                    <div className="col-span-3">Time (Mins)</div>
                    <div className="col-span-1 text-right">Del</div>
                  </div>

                  <div className="space-y-2">
                    {newSections.map((section, idx) => (
                      <div
                        key={section.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-md bg-slate-50 border border-slate-200"
                      >
                        <div className="sm:col-span-6 flex items-center gap-2">
                          <span className="w-5 h-5 rounded bg-red-100 text-red-700 font-black text-[10px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            required
                            value={section.name}
                            onChange={(e) =>
                              handleUpdateSection(section.id, "name", e.target.value)
                            }
                            placeholder={`Section ${idx + 1} Name (e.g., Reasoning)`}
                            className="w-full p-2 rounded border border-slate-200 bg-white focus:outline-none focus:border-red-500 font-medium"
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:col-span-5 sm:grid-cols-5 gap-2">
                          <div className="sm:col-span-2">
                            <label className="sm:hidden text-[10px] font-bold text-slate-500 block mb-0.5">
                              Questions
                            </label>
                            <input
                              type="number"
                              min={1}
                              required
                              value={section.questions || ""}
                              onChange={(e) =>
                                handleUpdateSection(section.id, "questions", e.target.value)
                              }
                              className="w-full p-2 rounded border border-slate-200 bg-white focus:outline-none focus:border-red-500 font-bold text-slate-900"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="sm:hidden text-[10px] font-bold text-slate-500 block mb-0.5">
                              Time (Mins)
                            </label>
                            <input
                              type="number"
                              min={1}
                              required
                              value={section.durationMinutes || ""}
                              onChange={(e) =>
                                handleUpdateSection(
                                  section.id,
                                  "durationMinutes",
                                  e.target.value
                                )
                              }
                              className="w-full p-2 rounded border border-slate-200 bg-white focus:outline-none focus:border-red-500 font-bold text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            disabled={newSections.length <= 1}
                            onClick={() => handleRemoveSection(section.id)}
                            title="Remove Section"
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Auto-Calculated Totals & Marking Config */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div className="p-2.5 rounded-md bg-red-50/70 border border-red-200">
                    <span className="text-[10px] font-bold uppercase text-red-700 block">
                      Total Questions
                    </span>
                    <div className="text-lg font-black text-slate-900 mt-0.5">
                      {computedTotalQuestions} Qs
                    </div>
                    <span className="text-[10px] text-slate-500">Auto-calculated</span>
                  </div>

                  <div className="p-2.5 rounded-md bg-red-50/70 border border-red-200">
                    <span className="text-[10px] font-bold uppercase text-red-700 block">
                      Total Duration
                    </span>
                    <div className="text-lg font-black text-slate-900 mt-0.5">
                      {computedTotalDuration} Mins
                    </div>
                    <span className="text-[10px] text-slate-500">Auto-calculated</span>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Total Marks
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newTotalMarks}
                      onChange={(e) => setNewTotalMarks(Number(e.target.value))}
                      className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Negative Penalty
                    </label>
                    <input
                      type="text"
                      value={newNegativeMark}
                      onChange={(e) => setNewNegativeMark(e.target.value)}
                      placeholder="e.g., 0.50 marks"
                      className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                    />
                  </div>
                </div>

                {/* 5. Question Language Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700 block">
                      Question Language *
                    </label>
                    <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                      {newLanguages.length === 2
                        ? "Bilingual (English & Hindi)"
                        : `${newLanguages[0]} Only`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { code: "English", label: "English" },
                      { code: "Hindi", label: "Hindi (हिन्दी)" },
                    ].map((lang) => {
                      const checked = newLanguages.includes(lang.code);
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => setNewLanguages((prev) => toggleLanguage(prev, lang.code))}
                          className={`p-2.5 rounded-md border font-bold text-xs flex items-center justify-between cursor-pointer transition ${
                            checked
                              ? "bg-red-50 border-red-500 text-red-700"
                              : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          <span>{lang.label}</span>
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-black ${
                              checked
                                ? "bg-red-600 text-white"
                                : "border border-slate-300 bg-slate-50 text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Access Tier Toggle */}
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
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
              </div>

              <div className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 rounded-b-lg shrink-0">
                <span className="text-[11px] font-semibold text-slate-500">
                  {newSections.length} Section{newSections.length > 1 ? "s" : ""} &bull;{" "}
                  {computedTotalQuestions} Qs &bull; {computedTotalDuration} Mins
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-3.5 py-2 rounded-md border border-slate-200 bg-white text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shadow-2xs disabled:opacity-50"
                  >
                    {isSaving ? "Saving..." : "Publish Test Series"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT / CONFIGURE TEST SERIES & SECTIONS */}
      {editingTest && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveEditedTest(e)}
            className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl border border-red-100 animate-in fade-in zoom-in-95 duration-150 text-xs"
          >
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
              <div>
                <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                  ID #{editingTest.dbId ?? editingTest.id} &bull; {editingTest.category}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1.5">
                  Edit Mock Test Series
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingTest(null)}
                className="text-slate-400 hover:text-red-600 text-lg font-bold transition cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Exam Category *</label>
                  <select
                    value={editingTest.category}
                    onChange={(e) =>
                      setEditingTest({ ...editingTest, category: e.target.value })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 bg-white font-medium"
                  >
                    {!examCategories.some((c) => c.code === editingTest.category) && (
                      <option value={editingTest.category}>{editingTest.category}</option>
                    )}
                    {examCategories.map((cat) => (
                      <option key={cat.id} value={cat.code}>
                        {cat.code} ({cat.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Target Exam Name</label>
                  <input
                    type="text"
                    value={editingTest.examName}
                    onChange={(e) =>
                      setEditingTest({ ...editingTest, examName: e.target.value })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Mock Test Name *</label>
                <input
                  type="text"
                  required
                  value={editingTest.title}
                  onChange={(e) => setEditingTest({ ...editingTest, title: e.target.value })}
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                />
              </div>

              {/* Edit Sections Builder */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 block">
                    Test Sections ({editSections.length})
                  </label>
                  <button
                    type="button"
                    onClick={handleAddEditSection}
                    className="px-2.5 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-600 font-bold border border-red-200 cursor-pointer"
                  >
                    + Add Section
                  </button>
                </div>

                <div className="space-y-2">
                  {editSections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-md bg-slate-50 border border-slate-200"
                    >
                      <div className="sm:col-span-6 flex items-center gap-2">
                        <span className="w-5 h-5 rounded bg-red-100 text-red-700 font-black text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          required
                          value={sec.name}
                          onChange={(e) =>
                            handleUpdateEditSection(sec.id, "name", e.target.value)
                          }
                          className="w-full p-2 rounded border border-slate-200 bg-white focus:outline-none focus:border-red-500 font-medium"
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:col-span-5 sm:grid-cols-5 gap-2">
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min={1}
                            required
                            value={sec.questions || ""}
                            onChange={(e) =>
                              handleUpdateEditSection(sec.id, "questions", e.target.value)
                            }
                            className="w-full p-2 rounded border border-slate-200 bg-white focus:outline-none focus:border-red-500 font-bold"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <input
                            type="number"
                            min={1}
                            required
                            value={sec.durationMinutes || ""}
                            onChange={(e) =>
                              handleUpdateEditSection(
                                sec.id,
                                "durationMinutes",
                                e.target.value
                              )
                            }
                            className="w-full p-2 rounded border border-slate-200 bg-white focus:outline-none focus:border-red-500 font-bold"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={editSections.length <= 1}
                          onClick={() => handleRemoveEditSection(sec.id)}
                          className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals & Marks */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-2.5 rounded-md bg-red-50/70 border border-red-200">
                  <span className="text-[10px] font-bold uppercase text-red-700 block">
                    Total Qs
                  </span>
                  <div className="text-lg font-black text-slate-900 mt-0.5">
                    {editTotalQuestions} Qs
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-red-50/70 border border-red-200">
                  <span className="text-[10px] font-bold uppercase text-red-700 block">
                    Total Time
                  </span>
                  <div className="text-lg font-black text-slate-900 mt-0.5">
                    {editTotalDuration} Mins
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Total Marks</label>
                  <input
                    type="number"
                    min={1}
                    value={editingTest.totalMarks}
                    onChange={(e) =>
                      setEditingTest({ ...editingTest, totalMarks: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Negative</label>
                  <input
                    type="text"
                    value={editingTest.negativeMarking || "0.50 marks"}
                    onChange={(e) =>
                      setEditingTest({ ...editingTest, negativeMarking: e.target.value })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 block">Question Language *</label>
                  <span className="text-[10px] font-bold text-red-600">
                    {(editingTest.languages || []).length === 2
                      ? "Bilingual"
                      : `${editingTest.languages?.[0] || "English"} Only`}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { code: "English", label: "English" },
                    { code: "Hindi", label: "Hindi (हिन्दी)" },
                  ].map((lang) => {
                    const currentLangs = editingTest.languages || ["English", "Hindi"];
                    const checked = currentLangs.includes(lang.code);
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() =>
                          setEditingTest({
                            ...editingTest,
                            languages: toggleLanguage(currentLangs, lang.code),
                          })
                        }
                        className={`p-2 rounded-md border font-bold cursor-pointer transition flex items-center justify-between ${
                          checked
                            ? "bg-red-50 border-red-500 text-red-700"
                            : "bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <span>{lang.label}</span>
                        <span>{checked ? "✓" : ""}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">Update Access Tier</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setEditingTest({ ...editingTest, isFree: true })}
                    className={`p-2 rounded-md border font-bold cursor-pointer transition ${
                      editingTest.isFree
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    Free Starter
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTest({ ...editingTest, isFree: false })}
                    className={`p-2 rounded-md border font-bold cursor-pointer transition ${
                      !editingTest.isFree
                        ? "bg-amber-600 text-white border-amber-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    Pro Pass Required
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 rounded-b-lg flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditingTest(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 bg-white text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shadow-2xs disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: VIEW MOCK TEST FULL DETAILS */}
      {viewingTest && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl border border-red-100 animate-in fade-in zoom-in-95 duration-150 text-xs">
            {/* Modal Header */}
            <div className="flex items-start justify-between px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0 gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                    ID #{viewingTest.dbId ?? viewingTest.id}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    {viewingTest.category}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      viewingTest.isFree
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}
                  >
                    {viewingTest.isFree ? "Free Starter" : "Pro Pass Required"}
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900 mt-2">
                  {viewingTest.title}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Target Exam: <strong className="text-slate-700">{viewingTest.examName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingTest(null)}
                className="text-slate-400 hover:text-red-600 text-lg font-bold transition cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
              {/* Summary Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Total Questions
                  </span>
                  <div className="text-base font-black text-slate-900 mt-0.5">
                    {viewingTest.questions} Qs
                  </div>
                </div>
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Total Time
                  </span>
                  <div className="text-base font-black text-slate-900 mt-0.5">
                    {viewingTest.durationMinutes} Mins
                  </div>
                </div>
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Total Marks
                  </span>
                  <div className="text-base font-black text-slate-900 mt-0.5">
                    {viewingTest.totalMarks} Marks
                  </div>
                </div>
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Negative Marking
                  </span>
                  <div className="text-sm font-black text-red-600 mt-0.5">
                    {viewingTest.negativeMarking || "0.50 marks"}
                  </div>
                </div>
              </div>

              {/* Language, Students Joined & Timestamps */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-md bg-red-50/40 border border-red-100">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Question Language
                  </span>
                  <span className="font-bold text-slate-900 mt-0.5 block">
                    {(viewingTest.languages || ["English", "Hindi"]).join(" & ")}
                    {(viewingTest.languages || []).length === 2 ? " (Bilingual)" : ""}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Aspirants Joined
                  </span>
                  <span className="font-black text-red-600 mt-0.5 block">
                    {(viewingTest.participants || 0).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Last Updated (DB)
                  </span>
                  <span className="font-bold text-slate-900 mt-0.5 block">
                    {viewingTest.updatedAt
                      ? new Date(viewingTest.updatedAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </span>
                </div>
              </div>

              {/* Complete Sections Breakdown Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 uppercase text-[11px] tracking-wider">
                    Sections Breakdown ({(viewingTest.sections || []).length})
                  </h4>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Auto-summed into total Qs &amp; time
                  </span>
                </div>

                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="py-2.5 px-3 w-12">#</th>
                        <th className="py-2.5 px-3">Section Name</th>
                        <th className="py-2.5 px-3 text-right">Questions</th>
                        <th className="py-2.5 px-3 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(viewingTest.sections || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-slate-400">
                            No sections configured.
                          </td>
                        </tr>
                      ) : (
                        (viewingTest.sections || []).map((sec, idx) => (
                          <tr key={sec.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-900">
                              {sec.name}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-slate-700">
                              {sec.questions} Qs
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-slate-700">
                              {sec.durationMinutes} Mins
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot className="bg-red-50/60 border-t border-red-100 font-black text-slate-900">
                      <tr>
                        <td className="py-2.5 px-3" colSpan={2}>
                          Total
                        </td>
                        <td className="py-2.5 px-3 text-right text-red-700">
                          {viewingTest.questions} Qs
                        </td>
                        <td className="py-2.5 px-3 text-right text-red-700">
                          {viewingTest.durationMinutes} Mins
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 rounded-b-lg flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const toEdit = viewingTest;
                  setViewingTest(null);
                  setEditingTest({ ...toEdit, sections: [...(toEdit.sections || [])] });
                }}
                className="px-3.5 py-2 rounded-md border border-red-200 bg-red-50 text-red-700 font-bold hover:bg-red-100 cursor-pointer"
              >
                Edit Test
              </button>
              <button
                type="button"
                onClick={() => setViewingTest(null)}
                className="px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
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
