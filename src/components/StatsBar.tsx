import React from "react";

interface StatsBarProps {
  categoriesCount?: number;
  testsCount?: number;
  questionsCount?: number;
  studentsCount?: number;
  loading?: boolean;
}

export default function StatsBar({
  categoriesCount = 0,
  testsCount = 0,
  questionsCount = 0,
  studentsCount = 0,
  loading = false,
}: StatsBarProps) {
  const formatStat = (val: number) => (loading && val === 0 ? "..." : val.toLocaleString("en-IN"));

  return (
    <section className="bg-red-600 text-white py-6 sm:py-8 border-y border-red-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 text-center">
          <div className="space-y-0.5 sm:space-y-1">
            <div className="text-2xl sm:text-4xl font-black">{formatStat(categoriesCount)}</div>
            <div className="text-[11px] sm:text-sm font-medium text-red-100">
              Active Exam Categories
            </div>
          </div>
          <div className="space-y-0.5 sm:space-y-1">
            <div className="text-2xl sm:text-4xl font-black">{formatStat(testsCount)}</div>
            <div className="text-[11px] sm:text-sm font-medium text-red-100">
              Live Mock Test Series
            </div>
          </div>
          <div className="space-y-0.5 sm:space-y-1">
            <div className="text-2xl sm:text-4xl font-black">{formatStat(questionsCount)}</div>
            <div className="text-[11px] sm:text-sm font-medium text-red-100">
              Bilingual Questions (EN / HI)
            </div>
          </div>
          <div className="space-y-0.5 sm:space-y-1">
            <div className="text-2xl sm:text-4xl font-black">{formatStat(studentsCount)}</div>
            <div className="text-[11px] sm:text-sm font-medium text-red-100">
              Registered Aspirants
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
