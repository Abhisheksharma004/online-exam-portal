"use client";

import React, { useState } from "react";
import { toast } from "@/components/ToastProvider";
import { MockTest } from "@/types/exam";
import { useAdmin } from "@/context/AdminContext";

export default function AdminMockTestsPage() {
  const { testsList, updateTestsList, examCategories } = useAdmin();

  // Mock Tests Filter State
  const [testSearch, setTestSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedTier, setSelectedTier] = useState<"ALL" | "free" | "paid">("ALL");

  // Create Mock Test Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("SSC");
  const [newExamName, setNewExamName] = useState("SSC CGL 2026");
  const [newQuestions, setNewQuestions] = useState(100);
  const [newDuration, setNewDuration] = useState(60);
  const [newTotalMarks, setNewTotalMarks] = useState(200);
  const [newNegativeMark, setNewNegativeMark] = useState("0.50 marks");
  const [newIsFree, setNewIsFree] = useState(true);

  // Edit Questions / Preview Modal State
  const [editingTest, setEditingTest] = useState<MockTest | null>(null);

  // Handle Create Mock Test
  const handleCreateMockTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.error("Please enter a test title.");
      return;
    }

    const created: MockTest = {
      id: `custom-${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory,
      examName: newExamName.trim() || newCategory,
      questions: Number(newQuestions) || 100,
      durationMinutes: Number(newDuration) || 60,
      totalMarks: Number(newTotalMarks) || 200,
      languages: ["English", "Hindi"],
      isFree: newIsFree,
      participants: 0,
      rating: 5.0,
      tag: "Live Now",
    };

    const updated = [created, ...testsList];
    updateTestsList(updated);

    setIsCreateModalOpen(false);
    setNewTitle("");
    toast.success(`"${created.title}" published to live student test catalog!`);
  };

  // Handle Delete Test
  const handleDeleteTest = (testId: string) => {
    const toDelete = testsList.find((t) => t.id === testId);
    if (!toDelete) return;

    if (confirm(`Are you sure you want to delete "${toDelete.title}"?`)) {
      const updated = testsList.filter((t) => t.id !== testId);
      updateTestsList(updated);
      toast.success("Mock test deleted successfully.");
    }
  };

  // Filtered Tests
  const filteredTests = testsList.filter((t) => {
    const matchesCategory = selectedCategory === "ALL" || t.category === selectedCategory;
    const matchesTier =
      selectedTier === "ALL" ||
      (selectedTier === "free" && t.isFree) ||
      (selectedTier === "paid" && !t.isFree);
    const matchesQuery =
      t.title.toLowerCase().includes(testSearch.toLowerCase()) ||
      t.examName.toLowerCase().includes(testSearch.toLowerCase()) ||
      t.id.toLowerCase().includes(testSearch.toLowerCase());
    return matchesCategory && matchesTier && matchesQuery;
  });

  const freeCount = testsList.filter((t) => t.isFree).length;
  const paidCount = testsList.filter((t) => !t.isFree).length;
  const totalAspirants = testsList.reduce((acc, cur) => acc + (cur.participants || 0), 0);

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Header Title & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

      {/* 4 Core KPI Cards (Matched identically with Overview KPI cards) */}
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
          <div className="text-2xl font-black text-slate-900 mt-2">{testsList.length} Series</div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>100% Live &amp; Bilingual</span>
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Free Starter Tests</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{freeCount} Tests</div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1">
            Open access for all aspirants
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Pro Pass Tests</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{paidCount} Tests</div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            Requires <span className="font-bold text-slate-800">Pro / Ultimate Pass</span>
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Total Aspirants</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-red-600 mt-2">
            {totalAspirants.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
            <span>&uarr; Active Enrollments</span>
            <span className="text-slate-400 font-medium">across categories</span>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex flex-col md:flex-row gap-3 items-center justify-between">
        {/* Search Box */}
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

        {/* Category Pills & Tier Select */}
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

          <div className="border-l border-slate-200 pl-2 ml-1 shrink-0">
            <select
              value={selectedTier}
              onChange={(e) => setSelectedTier(e.target.value as "ALL" | "free" | "paid")}
              className="bg-slate-100 text-slate-700 text-xs font-bold py-1 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
            >
              <option value="ALL">All Tiers</option>
              <option value="free">Free Starter</option>
              <option value="paid">Pro Pass</option>
            </select>
          </div>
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
              {filteredTests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No mock test series found matching your search.
                  </td>
                </tr>
              ) : (
                filteredTests.map((test) => (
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
                        onClick={() => setEditingTest(test)}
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: CREATE NEW MOCK TEST (Clean rounded-lg matching main dashboard) */}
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

      {/* MODAL: EDIT QUESTIONS / CONFIGURE TEST (Clean rounded-lg matching main dashboard) */}
      {editingTest && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-lg w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                  {editingTest.examName} &bull; {editingTest.category}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1.5 truncate max-w-sm">
                  {editingTest.title}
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

            <div className="space-y-3">
              <div className="p-3 bg-slate-50 rounded-md border border-slate-200 grid grid-cols-3 text-center gap-2">
                <div>
                  <div className="font-black text-slate-900">{editingTest.questions} Qs</div>
                  <div className="text-[10px] text-slate-400">Total Questions</div>
                </div>
                <div className="border-x border-slate-200">
                  <div className="font-black text-slate-900">{editingTest.durationMinutes} Mins</div>
                  <div className="text-[10px] text-slate-400">Duration</div>
                </div>
                <div>
                  <div className="font-black text-slate-900">{editingTest.totalMarks} Marks</div>
                  <div className="text-[10px] text-slate-400">Max Marks</div>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <span>&check;</span>
                  <span>Question Bank Synced</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  All {editingTest.questions} bilingual questions for this series are active and mapped to TCS CBT Simulator pattern.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">Edit Test Title</label>
                <input
                  type="text"
                  value={editingTest.title}
                  onChange={(e) => setEditingTest({ ...editingTest, title: e.target.value })}
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                />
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

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTest(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const updated = testsList.map((t) => (t.id === editingTest.id ? editingTest : t));
                  updateTestsList(updated);
                  toast.success(`Updated settings for "${editingTest.title}"`);
                  setEditingTest(null);
                }}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shadow-2xs"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
