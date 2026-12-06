"use client";

import React from "react";
import { ExamCategory, MockTest } from "@/types/exam";

interface HeroSectionProps {
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  onSearchSubmit: () => void;
  onExploreTestsClick: () => void;
  onStartFeaturedTest: (test?: MockTest) => void;
  featuredTest?: MockTest;
  quickCategories?: ExamCategory[];
  onQuickCategoryClick?: (catId: string) => void;
}

export default function HeroSection({
  searchQuery,
  setSearchQuery,
  onSearchSubmit,
  onExploreTestsClick,
  onStartFeaturedTest,
  featuredTest,
  quickCategories = [],
  onQuickCategoryClick,
}: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-red-50/70 via-white to-white py-8 sm:py-14 lg:py-20 border-b border-red-100/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Heading & CTA */}
          <div className="lg:col-span-7 space-y-5 sm:space-y-6">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 rounded-md text-[11px] sm:text-sm font-semibold bg-red-100 text-red-700 border border-red-200 max-w-full">
              <span className="w-2 h-2 rounded-full bg-red-600 animate-ping shrink-0"></span>
              <span className="truncate">#1 Ranked Online Exam Practice &amp; Mock Test Portal</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-gray-900 tracking-tight leading-[1.2]">
              Accelerate Your Exam Preparation with{" "}
              <span className="text-red-600">
                Your Exams Test
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-sm sm:text-base lg:text-lg text-gray-600 leading-relaxed max-w-2xl">
              Authentic Computer-Based Test (CBT) interface for SSC, Railway, Banking, Teaching,
              and Defense exams. Get instant All India Rank (AIR), detailed step-by-step solutions,
              and comprehensive subject-wise performance analysis.
            </p>

            {/* Search Box */}
            <div className="bg-white p-1.5 sm:p-2 rounded-lg border-2 border-red-200 shadow-md shadow-red-100/60 flex items-center gap-1.5 sm:gap-2 max-w-xl">
              <div className="relative flex-1 flex items-center pl-2.5 sm:pl-3 min-w-0">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onSearchSubmit();
                    if (e.key === "Escape") setSearchQuery("");
                  }}
                  placeholder="Search exam or mock test (SSC, RRB...)"
                  className="w-full text-xs sm:text-sm bg-transparent outline-none placeholder:text-gray-400 text-gray-900 font-medium pr-2 truncate"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear exam search"
                    className="text-gray-400 hover:text-gray-700 text-xs font-bold px-1.5 py-0.5 rounded cursor-pointer shrink-0"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onSearchSubmit}
                aria-label="Search"
                title="Search"
                className="w-9 h-9 sm:w-10 sm:h-10 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-md transition cursor-pointer flex items-center justify-center shrink-0"
              >
                <svg
                  className="w-4 h-4 sm:w-5 sm:h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </button>
            </div>

            {quickCategories.length > 0 && onQuickCategoryClick && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-gray-500 font-semibold mr-1">Popular:</span>
                {quickCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onQuickCategoryClick(cat.id)}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-red-50 border border-red-200 text-gray-700 hover:text-red-700 font-semibold transition cursor-pointer"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4 pt-1 sm:pt-2">
              <button
                onClick={onExploreTestsClick}
                className="w-full sm:w-auto px-5 py-3 rounded-md font-bold text-sm sm:text-base text-white bg-red-600 hover:bg-red-700 shadow-sm shadow-red-200 transition cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Explore Free Mock Tests</span>
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 8l4 4m0 0l-4 4m4-4H3"
                  />
                </svg>
              </button>
              <a
                href="#live-cbt"
                className="w-full sm:w-auto px-5 py-3 rounded-md font-bold text-sm sm:text-base text-red-600 bg-white hover:bg-red-50 border border-red-600 transition flex items-center justify-center gap-2"
              >
                <span>Try Live CBT Interface</span>
              </a>
            </div>

            {/* Key Trust Highlights */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4 pt-4 border-t border-red-100 max-w-lg">
              <div>
                <div className="text-base sm:text-xl lg:text-2xl font-black text-red-600">
                  100%
                </div>
                <div className="text-[11px] sm:text-xs text-gray-600 font-medium leading-snug">
                  Latest NTA / TCS Pattern
                </div>
              </div>
              <div>
                <div className="text-base sm:text-xl lg:text-2xl font-black text-red-600">
                  Bilingual
                </div>
                <div className="text-[11px] sm:text-xs text-gray-600 font-medium leading-snug">
                  English &amp; Hindi
                </div>
              </div>
              <div>
                <div className="text-base sm:text-xl lg:text-2xl font-black text-red-600">
                  Instant AIR
                </div>
                <div className="text-[11px] sm:text-xs text-gray-600 font-medium leading-snug">
                  Real-time Rank
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Hero Live Card */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-xl border border-red-200 shadow-lg shadow-red-100/50 p-4 sm:p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/10 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>

              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
                  </span>
                  <span className="text-xs font-bold text-red-600 uppercase tracking-wider">
                    Today&apos;s Featured Test
                  </span>
                </div>
                {featuredTest ? (
                  <span className="text-xs font-bold bg-red-50 text-red-700 px-2 py-0.5 rounded border border-red-200">
                    {featuredTest.isFree ? "100% FREE" : "FEATURED"}
                  </span>
                ) : (
                  <span className="text-xs font-bold bg-red-50 text-red-700 px-2 py-0.5 rounded border border-red-200">
                    LIVE PORTAL
                  </span>
                )}
              </div>

              {featuredTest ? (
                <div className="mt-4 space-y-4">
                  <h3 className="text-lg font-bold text-gray-900 leading-snug">
                    {featuredTest.title}
                  </h3>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="bg-red-50/70 p-2.5 rounded-md border border-red-100">
                      <span className="text-gray-500 block">Total Questions</span>
                      <span className="text-sm font-black text-gray-900">
                        {(featuredTest.savedQuestionsCount ?? 0) > 0
                          ? featuredTest.savedQuestionsCount
                          : featuredTest.questions}{" "}
                        Multiple Choice Qs
                      </span>
                    </div>
                    <div className="bg-red-50/70 p-2.5 rounded-md border border-red-100">
                      <span className="text-gray-500 block">Duration</span>
                      <span className="text-sm font-black text-gray-900">
                        {featuredTest.durationMinutes} Minutes
                      </span>
                    </div>
                    <div className="bg-red-50/70 p-2.5 rounded-md border border-red-100">
                      <span className="text-gray-500 block">Max Marks</span>
                      <span className="text-sm font-black text-gray-900">
                        {featuredTest.totalMarks} Marks
                      </span>
                    </div>
                    <div className="bg-red-50/70 p-2.5 rounded-md border border-red-100">
                      <span className="text-gray-500 block">Exam Category</span>
                      <span className="text-sm font-black text-red-600 block mt-0.5">
                        {featuredTest.category}
                      </span>
                    </div>
                  </div>

                  {/* Section Breakdown */}
                  {featuredTest.sections && featuredTest.sections.length > 0 && (
                    <div className="text-xs space-y-1.5 pt-1">
                      <span className="font-bold text-gray-700">Sections Covered:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {featuredTest.sections.map((sec) => (
                          <span
                            key={sec.id}
                            className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-medium"
                          >
                            {sec.name} ({sec.questions})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => onStartFeaturedTest(featuredTest)}
                    className="w-full mt-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-md transition shadow-sm shadow-red-200 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Start Test Now</span>
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2.2}
                        d="M14 5l7 7m0 0l-7 7m7-7H3"
                      />
                    </svg>
                  </button>

                  <p className="text-[11px] text-center text-gray-500">
                    Instant scorecard, bilingual solutions &amp; All India Rank included.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <h3 className="text-lg font-bold text-gray-900 leading-snug">
                    Real-Time CBT Mock Test Series
                  </h3>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Browse competitive exam mock tests organized by sections with live timers, instant scoring, and All India Rank analysis.
                  </p>
                  <button
                    onClick={onExploreTestsClick}
                    className="w-full mt-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-md transition shadow-sm shadow-red-200 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Explore Exam Categories</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
