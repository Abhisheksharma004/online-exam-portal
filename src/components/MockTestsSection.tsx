"use client";

import React, { useState } from "react";
import { ExamCategory, MockTest } from "@/types/exam";
import MockTestCard from "./MockTestCard";

interface MockTestsSectionProps {
  tests: MockTest[];
  categories: ExamCategory[];
  selectedCategory: string;
  searchQuery: string;
  onSearchChange?: (val: string) => void;
  readyOnly?: boolean;
  onToggleReadyOnly?: (val: boolean) => void;
  loading?: boolean;
  onSelectCategory: (cat: string) => void;
  onResetFilters: () => void;
  onStartTest: (test: MockTest) => void;
}

export default function MockTestsSection({
  tests,
  categories,
  selectedCategory,
  searchQuery,
  onSearchChange,
  readyOnly = false,
  onToggleReadyOnly,
  loading = false,
  onSelectCategory,
  onResetFilters,
  onStartTest,
}: MockTestsSectionProps) {
  const [showAll, setShowAll] = useState(false);
  const visibleTests = showAll ? tests : tests.slice(0, 6);

  return (
    <section id="mock-tests" className="scroll-mt-24 py-10 sm:py-16 bg-red-50/40 border-t border-red-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:gap-5 pb-5 sm:pb-6 border-b border-red-200">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="inline-block text-xs font-bold text-red-600 bg-white border border-red-200 px-3 py-1 rounded-full uppercase tracking-wider mb-2">
                Mock Test Series
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
                Available Mock Tests ({tests.length})
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Active Category: <strong className="text-red-600">{selectedCategory}</strong>
                {searchQuery && (
                  <span>
                    {" "}
                    | Search Filter: <span className="underline">{searchQuery}</span>
                  </span>
                )}
              </p>
            </div>

            {/* Quick Filter Pill Buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              {categories.map((cat) => {
                const isSelected =
                  selectedCategory.trim().toLowerCase() === cat.id.trim().toLowerCase();
                return (
                  <button
                    key={cat.id}
                    onClick={() => onSelectCategory(cat.id)}
                    className={`text-[11px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-md border transition cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? "bg-red-600 text-white border-red-600 shadow-xs"
                        : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    {cat.id === "ALL" ? "All Exams" : cat.id}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Search & Ready Filter Toolbar */}
          {(onSearchChange || onToggleReadyOnly) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {onSearchChange && (
                <div className="relative w-full sm:w-80">
                  <svg
                    className="w-4 h-4 text-gray-400 absolute left-3 top-2.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Filter mock tests by title, exam, section..."
                    className="w-full pl-9 pr-8 py-2 text-xs bg-white rounded-md border border-red-200 focus:outline-none focus:border-red-500 font-medium text-gray-900"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange("")}
                      aria-label="Clear mock test filter"
                      className="absolute right-2.5 top-2 text-gray-400 hover:text-gray-700 text-xs font-bold cursor-pointer px-1"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}

              {onToggleReadyOnly && (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => onToggleReadyOnly(false)}
                    className={`flex-1 sm:flex-none px-3 py-1.5 rounded-md text-xs font-bold border transition cursor-pointer ${
                      !readyOnly
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    All Tests
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleReadyOnly(true)}
                    className={`flex-1 sm:flex-none px-3 py-1.5 rounded-md text-xs font-bold border transition cursor-pointer ${
                      readyOnly
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    Ready to Attempt
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Test Cards Grid */}
        {loading && tests.length === 0 ? (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-lg border border-red-100 p-5 space-y-4 animate-pulse"
              >
                <div className="flex justify-between">
                  <div className="h-5 w-20 bg-red-100 rounded" />
                  <div className="h-5 w-16 bg-red-100 rounded" />
                </div>
                <div className="h-6 w-3/4 bg-slate-200 rounded" />
                <div className="h-14 w-full bg-slate-100 rounded-md" />
                <div className="h-9 w-full bg-red-100 rounded-md" />
              </div>
            ))}
          </div>
        ) : tests.length > 0 ? (
          <>
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleTests.map((test) => (
                <MockTestCard key={test.id} test={test} onStartTest={onStartTest} />
              ))}
            </div>
            {tests.length > 6 && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="px-5 py-2.5 rounded-md bg-white hover:bg-red-50 text-red-600 border border-red-300 font-bold text-xs transition cursor-pointer shadow-2xs"
                >
                  {showAll ? "Show Less Tests" : `Show All ${tests.length} Mock Tests`}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="mt-8 text-center py-16 bg-white rounded-lg border border-red-200">
            <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-2">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-gray-800">No Tests Found</h3>
            <p className="text-sm text-gray-500 mt-1">
              Please try searching with another keyword or change your category filter.
            </p>
            <button
              onClick={onResetFilters}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-md text-sm font-bold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
