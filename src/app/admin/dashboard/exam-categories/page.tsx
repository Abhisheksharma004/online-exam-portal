"use client";

import React, { useMemo, useState } from "react";
import { toast } from "@/components/ToastProvider";
import { useAdmin, AdminExamCategory } from "@/context/AdminContext";
import AdminActionButtons from "@/components/AdminActionButtons";
import AdminAccessDenied from "@/components/AdminAccessDenied";
import { canManageCategories } from "@/lib/adminRbac";

const formatUpdatedTimestamp = (iso: string | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function AdminExamCategoriesPage() {
  const {
    adminUser,
    adminAuthReady,
    examCategories,
    testsList,
    categoriesLoading,
    categoriesError,
    totalDbStudents,
    refreshExamCategories,
    createExamCategory,
    updateExamCategory,
    deleteExamCategory,
  } = useAdmin();

  const liveTestCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const test of testsList) {
      const code = (test.category || "").trim().toLowerCase();
      if (!code) continue;
      map.set(code, (map.get(code) || 0) + 1);
    }
    return map;
  }, [testsList]);

  // Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "active" | "draft">("ALL");

  // Create Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newTargetExams, setNewTargetExams] = useState("");
  const [newIsActive, setNewIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Edit Modal State
  const [editingCategory, setEditingCategory] = useState<AdminExamCategory | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Create Category Handler
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCode.trim()) {
      toast.error("Please enter both category name and short code.");
      return;
    }

    setIsSaving(true);
    try {
      const created = await createExamCategory({
        name: newName.trim(),
        code: newCode.trim(),
        targetExams: newTargetExams.trim(),
        isActive: newIsActive,
      });
      setIsCreateModalOpen(false);
      setNewName("");
      setNewCode("");
      setNewTargetExams("");
      setNewIsActive(true);
      toast.success(`"${created.name}" created successfully!`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save category.");
    } finally {
      setIsSaving(false);
    }
  };

  // Edit Category Handler
  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;

    if (!editingCategory.name.trim() || !editingCategory.code.trim()) {
      toast.error("Category name and code cannot be empty.");
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateExamCategory(editingCategory.id, {
        name: editingCategory.name.trim(),
        code: editingCategory.code.trim(),
        targetExams: editingCategory.targetExams.trim(),
        isActive: editingCategory.isActive,
      });
      setEditingCategory(null);
      toast.success(`Updated "${updated.name}" successfully.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update category.");
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Category Handler (Persisted to MySQL)
  const handleDeleteCategory = async (cat: AdminExamCategory) => {
    if (!confirm(`Are you sure you want to delete "${cat.name}" from the database?`)) {
      return;
    }

    setDeletingId(cat.id);
    try {
      await deleteExamCategory(cat.id);
      toast.success(`"${cat.name}" deleted from database.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete category.");
    } finally {
      setDeletingId(null);
    }
  };

  // Toggle Active Status (Persisted to MySQL)
  const handleToggleStatus = async (cat: AdminExamCategory) => {
    setTogglingId(cat.id);
    try {
      await updateExamCategory(cat.id, { isActive: !cat.isActive });
      toast.info(`"${cat.name}" marked as ${!cat.isActive ? "Active" : "Draft"}.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setTogglingId(null);
    }
  };

  // Filtered Categories
  const filteredCategories = examCategories.filter((cat) => {
    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "active" && cat.isActive) ||
      (statusFilter === "draft" && !cat.isActive);
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      cat.name.toLowerCase().includes(q) ||
      cat.code.toLowerCase().includes(q) ||
      cat.targetExams.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const activeCount = examCategories.filter((c) => c.isActive).length;
  const draftCount = examCategories.filter((c) => !c.isActive).length;

  if (adminAuthReady && !canManageCategories(adminUser?.role, adminUser?.permissions)) {
    return (
      <AdminAccessDenied
        title="Exam Categories Restricted"
        message="You do not have permission to view or modify Exam Categories management. Switch to Mock Tests Series or Question Bank."
      />
    );
  }

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Header Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Exam Categories Directory
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage competitive exam categories synced in real time.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void refreshExamCategories(false)}
            disabled={categoriesLoading}
            className="p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer disabled:opacity-50"
            title="Refresh Real-Time Data"
            aria-label="Refresh Exam Categories"
          >
            <svg
              className={`w-4 h-4 ${categoriesLoading ? "animate-spin text-red-600" : ""}`}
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
            <span>Create Exam Category</span>
          </button>
        </div>
      </div>

      {/* Database Error Banner */}
      {categoriesError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs">
          <div className="text-red-700 font-semibold">
            Database Error: {categoriesError}
          </div>
          <button
            type="button"
            onClick={() => void refreshExamCategories(false)}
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
            <span>Total Categories</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {categoriesLoading && examCategories.length === 0 ? "..." : `${examCategories.length} Streams`}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Live Synced Catalog</span>
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Active Streams</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {categoriesLoading && examCategories.length === 0 ? "..." : `${activeCount} Live`}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1">
            Published &amp; Visible
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Draft Categories</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {categoriesLoading && examCategories.length === 0 ? "..." : `${draftCount} Hidden`}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">
            Awaiting publication
          </div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>Registered Aspirants</span>
            <span className="p-1.5 rounded-md bg-red-50 text-red-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </span>
          </div>
          <div className="text-2xl font-black text-red-600 mt-2">
            {categoriesLoading && examCategories.length === 0 ? "..." : totalDbStudents.toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-1">
            Live registered accounts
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
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search category by name, code, or target exams..."
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear category search"
              className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
            >
              ✕
            </button>
          )}
        </div>

        {/* Status Filter Pills */}
        <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          {[
            { id: "ALL", label: "All Categories" },
            { id: "active", label: "Active Only" },
            { id: "draft", label: "Draft / Hidden" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as "ALL" | "active" | "draft")}
              className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? "bg-red-600 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Categories Table & Mobile Cards */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        {/* Mobile Touch Cards (sm:hidden) */}
        <div className="sm:hidden divide-y divide-slate-100">
          {categoriesLoading && examCategories.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Loading live exam categories...
            </div>
          ) : filteredCategories.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {examCategories.length === 0
                ? 'No exam categories stored yet. Tap "Create Exam Category".'
                : "No exam categories match your current filter."}
            </div>
          ) : (
            filteredCategories.map((cat) => {
              const liveTests = liveTestCountByCode.get(cat.code.trim().toLowerCase()) || 0;
              return (
                <div key={`m-${cat.id}`} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px] font-mono">
                        {cat.code}
                      </span>
                      <div className="font-bold text-slate-900 mt-1">{cat.name}</div>
                    </div>
                    <button
                      type="button"
                      disabled={togglingId === cat.id}
                      onClick={() => void handleToggleStatus(cat)}
                      className={`px-2 py-0.5 rounded font-bold text-[10px] border cursor-pointer transition shrink-0 ${
                        cat.isActive
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      {togglingId === cat.id ? "..." : cat.isActive ? "Active" : "Draft"}
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                    <span className="font-bold text-red-600">
                      {liveTests} Live Test{liveTests !== 1 ? "s" : ""}
                    </span>
                    <span>&bull;</span>
                    <span>{cat.studentCount.toLocaleString()} Aspirants</span>
                    <span>&bull;</span>
                    <span>{formatUpdatedTimestamp(cat.updatedAt)}</span>
                  </div>
                  <div className="flex justify-end pt-1">
                    <AdminActionButtons
                      onEdit={() => setEditingCategory(cat)}
                      onDelete={() => void handleDeleteCategory(cat)}
                      isDeleting={deletingId === cat.id}
                      itemLabel={cat.name}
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
                <th className="py-3 px-4">Category Name</th>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Target Exams Covered</th>
                <th className="py-3 px-4">Aspirants</th>
                <th className="py-3 px-4">Updated</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categoriesLoading && examCategories.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Loading live exam categories...
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    {examCategories.length === 0
                      ? 'No exam categories stored yet. Click "Create Exam Category" to add one.'
                      : "No exam categories match your current search or filter."}
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat) => {
                  const liveTests = liveTestCountByCode.get(cat.code.trim().toLowerCase()) || 0;
                  return (
                    <tr key={cat.id} className="hover:bg-red-50/20 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-400">
                        #{cat.id}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <div>{cat.name}</div>
                        <div className="mt-0.5 text-[10px] font-bold text-red-600">
                          {liveTests} Live Test{liveTests !== 1 ? "s" : ""}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px] font-mono">
                          {cat.code}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs">
                        <div className="truncate font-medium text-slate-700">
                          {cat.targetExams || "—"}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-black text-slate-900">
                        {cat.studentCount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-500 whitespace-nowrap">
                        {formatUpdatedTimestamp(cat.updatedAt)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={togglingId === cat.id}
                          onClick={() => void handleToggleStatus(cat)}
                          className={`px-2 py-0.5 rounded font-bold text-[10px] border cursor-pointer transition disabled:opacity-50 ${
                            cat.isActive
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                          }`}
                        >
                          {togglingId === cat.id ? "..." : cat.isActive ? "Active" : "Draft"}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <AdminActionButtons
                          onEdit={() => setEditingCategory(cat)}
                          onDelete={() => void handleDeleteCategory(cat)}
                          isDeleting={deletingId === cat.id}
                          itemLabel={cat.name}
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

      {/* MODAL: CREATE EXAM CATEGORY */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-lg w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-600"></span>
                <h3 className="text-base font-black text-slate-900">
                  Create New Exam Category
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

            <form onSubmit={(e) => void handleCreateCategory(e)} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Category Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., SSC Exams"
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Category Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="e.g., SSC"
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Target Exams Covered
                </label>
                <input
                  type="text"
                  value={newTargetExams}
                  onChange={(e) => setNewTargetExams(e.target.value)}
                  placeholder="e.g., SSC CGL, SSC CHSL, SSC GD"
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                />
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newIsActive}
                    onChange={(e) => setNewIsActive(e.target.checked)}
                    className="w-4 h-4 accent-red-600 rounded"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Publish immediately as Active Category
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Uncheck to save as Draft in database.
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
                  disabled={isSaving}
                  className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer shadow-2xs disabled:opacity-50"
                >
                  {isSaving ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT EXAM CATEGORY */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleUpdateCategory(e)}
            className="bg-white rounded-lg max-w-lg w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                  ID #{editingCategory.id} &bull; {editingCategory.code}
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1.5">
                  Edit Exam Category
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="text-slate-400 hover:text-red-600 text-lg font-bold transition cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Category Display Name *</label>
                  <input
                    type="text"
                    required
                    value={editingCategory.name}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, name: e.target.value })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Category Code *</label>
                  <input
                    type="text"
                    required
                    value={editingCategory.code}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, code: e.target.value })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Target Exams Covered</label>
                <input
                  type="text"
                  value={editingCategory.targetExams}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, targetExams: e.target.value })
                  }
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">Visibility Status</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setEditingCategory({ ...editingCategory, isActive: true })}
                    className={`p-2 rounded-md border font-bold cursor-pointer transition ${
                      editingCategory.isActive
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCategory({ ...editingCategory, isActive: false })}
                    className={`p-2 rounded-md border font-bold cursor-pointer transition ${
                      !editingCategory.isActive
                        ? "bg-amber-600 text-white border-amber-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    Draft / Hidden
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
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
    </div>
  );
}
