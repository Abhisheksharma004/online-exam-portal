"use client";

import React from "react";
import { MockTest } from "@/types/exam";

interface TopAlertBarProps {
  onQuickAction: () => void;
  featuredTest?: MockTest;
  testsCount?: number;
}

export default function TopAlertBar({
  onQuickAction,
  featuredTest,
  testsCount = 0,
}: TopAlertBarProps) {
  return (
    <div className="bg-red-600 text-white text-[11px] sm:text-sm py-1.5 sm:py-2 px-3 sm:px-4 text-center font-medium shadow-sm">
      <div className="max-w-7xl mx-auto flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap leading-snug">
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-white text-red-600 animate-pulse">
          LIVE
        </span>
        {featuredTest ? (
          <span>
            {testsCount > 1 ? `${testsCount} Live Mock Tests: ` : "Featured Mock Test: "}
            <strong>{featuredTest.title}</strong> ({featuredTest.category}) is live now!
          </span>
        ) : (
          <span>
            All India CBT Mock Test Series is live — practice real exam-pattern papers!
          </span>
        )}
        <button
          onClick={onQuickAction}
          className="underline underline-offset-2 hover:text-red-100 font-semibold ml-1 cursor-pointer"
        >
          Start Test Now &rarr;
        </button>
      </div>
    </div>
  );
}
