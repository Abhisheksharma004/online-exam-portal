"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { MockTest } from "@/types/exam";
import { toast } from "@/components/ToastProvider";

interface ExamQuestion {
  id: number;
  sectionName: string;
  slotIndex: number;
  questionText: string;
  options: string[];
  marks: number;
  negativeMarks: number;
  languages: string[];
}

interface ReviewQuestion {
  id: number;
  sectionName: string;
  questionText: string;
  options: string[];
  correctOption: number;
  selectedOption: number | null;
  marks: number;
  negativeMarks: number;
  explanation?: string;
}

interface SubmittedAttempt {
  id: string;
  testTitle: string;
  category: string;
  date: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  percentile: number;
  airRank: number;
  totalCandidates: number;
  timeSpentMinutes: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  subjectBreakdown: {
    subject: string;
    score: string;
    accuracy: string;
    topperScore: string;
  }[];
}

const getOptionLabel = (idx: number) => String.fromCharCode(65 + idx);

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function LiveCbtExamContent() {
  const params = useParams<{ testId: string }>();
  const router = useRouter();
  const testIdParam = params?.testId || "";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("Aspirant");
  const [mockTest, setMockTest] = useState<MockTest | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);

  // Exam Progress State
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [visitedIds, setVisitedIds] = useState<Record<number, boolean>>({});
  const [markedIds, setMarkedIds] = useState<Record<number, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [totalExamSeconds, setTotalExamSeconds] = useState<number>(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // CBT UX Upgrades: Font Size, Fullscreen, Tab Integrity, Palette Filter, Mobile Drawer
  const [fontScale, setFontScale] = useState<"sm" | "md" | "lg">("md");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [paletteScope, setPaletteScope] = useState<"all" | "section">("all");
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  // Result, Rating & Bookmarks State
  const [submittedAttempt, setSubmittedAttempt] = useState<SubmittedAttempt | null>(null);
  const [reviewQuestions, setReviewQuestions] = useState<ReviewQuestion[]>([]);
  const [reviewFilter, setReviewFilter] = useState<"all" | "correct" | "incorrect" | "unattempted">("all");
  const [userRating, setUserRating] = useState<number>(0);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [bookmarkedQIds, setBookmarkedQIds] = useState<number[]>([]);

  const hasAutoSubmittedRef = useRef(false);
  const submitHandlerRef = useRef<() => void>(() => {});
  const prevWarnedTabCountRef = useRef(0);
  const draftKey = testIdParam ? `yet_exam_draft_${testIdParam}` : "";

  // Load Student, Bookmarks + Exam Questions (with sessionStorage draft recovery)
  useEffect(() => {
    let isMounted = true;
    if (!testIdParam) return;

    Promise.all([
      fetch("/api/student/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/student/exams/${testIdParam}`, { cache: "no-store" }).then(async (r) => ({
        ok: r.ok,
        status: r.status,
        data: await r.json(),
      })),
      fetch("/api/student/bookmarks", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([meRes, examRes, bmRes]) => {
        if (!isMounted) return;
        if (examRes.status === 401) {
          router.replace("/login");
          return;
        }
        if (meRes?.authenticated && meRes.user?.name) {
          setStudentName(String(meRes.user.name));
        }
        if (bmRes?.success && Array.isArray(bmRes.bookmarkedQuestionIds)) {
          setBookmarkedQIds(bmRes.bookmarkedQuestionIds.map((id: number) => Number(id)));
        }
        if (!examRes.ok || !examRes.data?.success) {
          throw new Error(examRes.data?.error || "Failed to load mock test.");
        }

        const loadedTest: MockTest = examRes.data.mockTest;
        const loadedQuestions: ExamQuestion[] = Array.isArray(examRes.data.questions)
          ? examRes.data.questions
          : [];

        const durationSecs = Math.max(60, (Number(loadedTest.durationMinutes) || 30) * 60);
        setMockTest(loadedTest);
        setQuestions(loadedQuestions);
        setTotalExamSeconds(durationSecs);

        // Recover unfinished draft after accidental reload
        let restored = false;
        try {
          const savedRaw = sessionStorage.getItem(`yet_exam_draft_${testIdParam}`);
          if (savedRaw) {
            const parsed = JSON.parse(savedRaw) as {
              answers?: Record<number, number>;
              markedIds?: Record<number, boolean>;
              visitedIds?: Record<number, boolean>;
              currentIdx?: number;
              secondsLeft?: number;
            };
            if (parsed && typeof parsed.secondsLeft === "number" && parsed.secondsLeft > 5) {
              if (parsed.answers) setAnswers(parsed.answers);
              if (parsed.markedIds) setMarkedIds(parsed.markedIds);
              if (parsed.visitedIds) setVisitedIds(parsed.visitedIds);
              if (
                typeof parsed.currentIdx === "number" &&
                parsed.currentIdx >= 0 &&
                parsed.currentIdx < loadedQuestions.length
              ) {
                setCurrentIdx(parsed.currentIdx);
              }
              setSecondsLeft(Math.min(durationSecs, parsed.secondsLeft));
              restored = true;
              toast.info("Restored your in-progress answers & timer!");
            }
          }
        } catch {
          // ignore corrupted storage
        }

        if (!restored) {
          if (loadedQuestions.length > 0) {
            setVisitedIds({ [loadedQuestions[0].id]: true });
          }
          setSecondsLeft(durationSecs);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setLoadError(err instanceof Error ? err.message : "Failed to load exam.");
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [testIdParam, router]);

  // Persist exam draft in sessionStorage during live exam
  useEffect(() => {
    if (loading || loadError || submittedAttempt || !draftKey || questions.length === 0) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          answers,
          markedIds,
          visitedIds,
          currentIdx,
          secondsLeft,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [loading, loadError, submittedAttempt, draftKey, questions.length, answers, markedIds, visitedIds, currentIdx, secondsLeft]);

  // Tab switch integrity detection + fullscreen listener
  useEffect(() => {
    if (loading || loadError || submittedAttempt) return;

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setTabSwitchCount((c) => c + 1);
      }
    };

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, [loading, loadError, submittedAttempt]);

  // Show tab-switch toast after state commits (never inside state updater)
  useEffect(() => {
    if (tabSwitchCount > prevWarnedTabCountRef.current) {
      prevWarnedTabCountRef.current = tabSwitchCount;
      if (!submittedAttempt) {
        toast.error(`Warning #${tabSwitchCount}: Tab switching detected during live exam!`);
      }
    }
  }, [tabSwitchCount, submittedAttempt]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast.error("Fullscreen mode unavailable in this browser.");
    }
  };

  const handleRateTest = async (stars: number) => {
    if (!mockTest || ratingSubmitting) return;
    const numericId = Number(mockTest.dbId ?? mockTest.id);
    if (!Number.isInteger(numericId) || numericId <= 0) return;

    setRatingSubmitting(true);
    try {
      const res = await fetch("/api/student/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockTestId: numericId, rating: stars }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save rating.");
      }
      setUserRating(stars);
      toast.success(`Rated ${stars}★! Test average updated to ${data.rating}★.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to submit rating.");
    } finally {
      setRatingSubmitting(false);
    }
  };

  const handleToggleBookmarkReview = async (questionId: number) => {
    try {
      const res = await fetch("/api/student/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update bookmark.");
      }
      if (Array.isArray(data.bookmarkedQuestionIds)) {
        setBookmarkedQIds(data.bookmarkedQuestionIds.map((id: number) => Number(id)));
      }
      toast.success(data.bookmarked ? "Question saved to Bookmarks!" : "Removed from Bookmarks.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Bookmark failed.");
    }
  };

  const handleSubmitExam = useCallback(async () => {
    if (isSubmitting || submittedAttempt || !mockTest) return;
    setIsSubmitting(true);
    setShowSubmitConfirm(false);

    try {
      const timeSpent = Math.max(1, totalExamSeconds - secondsLeft);
      const numericTestId = Number(mockTest.dbId ?? mockTest.id);
      const stringKeyedAnswers: Record<string, number> = {};
      for (const [qId, optIdx] of Object.entries(answers)) {
        stringKeyedAnswers[String(qId)] = optIdx;
      }

      const res = await fetch("/api/student/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mockTestId: numericTestId,
          answers: stringKeyedAnswers,
          timeSpentSeconds: timeSpent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.attempt) {
        throw new Error(data.error || "Failed to submit exam.");
      }

      try {
        if (draftKey) sessionStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      setSubmittedAttempt(data.attempt);
      setReviewQuestions(Array.isArray(data.reviewQuestions) ? data.reviewQuestions : []);
      toast.success("Exam submitted! Scorecard saved to your profile.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to submit exam.");
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, submittedAttempt, mockTest, totalExamSeconds, secondsLeft, answers, draftKey]);

  useEffect(() => {
    submitHandlerRef.current = () => {
      void handleSubmitExam();
    };
  }, [handleSubmitExam]);

  // Real-time countdown timer
  useEffect(() => {
    if (loading || loadError || submittedAttempt || totalExamSeconds === 0) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            submitHandlerRef.current();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, loadError, submittedAttempt, totalExamSeconds]);

  const sectionNames = useMemo(() => {
    const names: string[] = [];
    for (const q of questions) {
      if (!names.includes(q.sectionName)) names.push(q.sectionName);
    }
    return names;
  }, [questions]);

  const currentQuestion = questions[currentIdx] || null;

  const goToQuestion = (idx: number) => {
    if (idx < 0 || idx >= questions.length) return;
    setCurrentIdx(idx);
    setIsPaletteOpen(false);
    const q = questions[idx];
    if (q) {
      setVisitedIds((prev) => ({ ...prev, [q.id]: true }));
    }
  };

  const handleJumpSection = (secName: string) => {
    const firstIdx = questions.findIndex((q) => q.sectionName === secName);
    if (firstIdx >= 0) goToQuestion(firstIdx);
  };

  const handleSelectOption = (optionIdx: number) => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIdx }));
    setVisitedIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    setMarkedIds((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  };

  const handleSaveAndNext = () => {
    if (!currentQuestion) return;
    setMarkedIds((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    if (currentIdx + 1 < questions.length) {
      goToQuestion(currentIdx + 1);
    } else {
      setShowSubmitConfirm(true);
    }
  };

  const handleMarkAndNext = () => {
    if (!currentQuestion) return;
    setMarkedIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
    if (currentIdx + 1 < questions.length) {
      goToQuestion(currentIdx + 1);
    } else {
      setShowSubmitConfirm(true);
    }
  };

  // Palette summary counts
  const paletteCounts = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let review = 0;
    let notVisited = 0;

    for (const q of questions) {
      const hasAns = answers[q.id] !== undefined;
      const isMarked = Boolean(markedIds[q.id]);
      const isVisited = Boolean(visitedIds[q.id]);

      if (isMarked) {
        review++;
      } else if (hasAns) {
        answered++;
      } else if (isVisited) {
        notAnswered++;
      } else {
        notVisited++;
      }
    }
    return { answered, notAnswered, review, notVisited };
  }, [questions, answers, markedIds, visitedIds]);

  const filteredReviewQuestions = useMemo(() => {
    return reviewQuestions.filter((rq) => {
      if (reviewFilter === "correct") {
        return rq.selectedOption !== null && rq.selectedOption === rq.correctOption;
      }
      if (reviewFilter === "incorrect") {
        return rq.selectedOption !== null && rq.selectedOption !== rq.correctOption;
      }
      if (reviewFilter === "unattempted") {
        return rq.selectedOption === null;
      }
      return true;
    });
  }, [reviewQuestions, reviewFilter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-3">
        <div className="w-10 h-10 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
        <div className="text-sm font-black text-slate-900">Loading CBT Examination Arena...</div>
        <p className="text-xs text-slate-500">Fetching verified bilingual questions from database.</p>
      </div>
    );
  }

  if (loadError || !mockTest || questions.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm max-w-md w-full p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto font-black text-lg">
            !
          </div>
          <h1 className="text-lg font-black text-slate-900">Unable to Start Exam</h1>
          <p className="text-xs text-slate-600">
            {loadError || "Questions have not been configured for this mock test yet."}
          </p>
          <Link
            href="/login/dashboard"
            className="inline-block px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition"
          >
            &larr; Back to Student Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // POST-SUBMISSION REAL SCORECARD & ANSWER KEY REVIEW
  if (submittedAttempt) {
    return (
      <div className="min-h-screen bg-slate-50 p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
        <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
          {/* Header Banner */}
          <div className="bg-white rounded-xl border border-red-200 shadow-sm p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div>
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                Exam Submitted &amp; Saved
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-2">
                {submittedAttempt.testTitle}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Candidate: <strong className="text-slate-800">{studentName}</strong> &bull; Attempt ID: <span className="font-mono">{submittedAttempt.id}</span>
              </p>
            </div>
            <Link
              href="/login/dashboard"
              className="px-4 py-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition text-center shrink-0"
            >
              &larr; Back to Student Dashboard
            </Link>
          </div>

          {/* 4 Main Result KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Your Score</div>
              <div className="text-2xl font-black text-red-600 mt-1">
                {submittedAttempt.score}{" "}
                <span className="text-sm font-bold text-slate-400">/ {submittedAttempt.totalMarks}</span>
              </div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Accuracy</div>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                {submittedAttempt.accuracy}%
              </div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Rank (AIR)</div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                #{submittedAttempt.airRank}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  of {submittedAttempt.totalCandidates}
                </span>
              </div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-400 uppercase">Summary</div>
              <div className="text-xs font-bold mt-2 flex flex-wrap items-center gap-2">
                <span className="text-emerald-700">{submittedAttempt.correctCount} Correct</span>
                <span className="text-slate-300">|</span>
                <span className="text-red-600">{submittedAttempt.incorrectCount} Wrong</span>
                <span className="text-slate-300">|</span>
                <span className="text-slate-500">{submittedAttempt.unattemptedCount} Skipped</span>
              </div>
            </div>
          </div>

          {/* Section Breakdown Table + Rate Mock Test */}
          <div className="bg-white rounded-lg border border-red-100 shadow-2xs p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">Rate This Mock Test</h3>
              <p className="text-[11px] text-slate-500">
                Your star rating updates the live portal average rating in real time.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  disabled={ratingSubmitting}
                  onClick={() => void handleRateTest(star)}
                  className={`w-9 h-9 rounded-md border font-black text-base flex items-center justify-center transition cursor-pointer ${
                    userRating >= star
                      ? "bg-amber-400 border-amber-500 text-white shadow-2xs"
                      : "bg-slate-50 border-slate-200 text-slate-400 hover:border-amber-400 hover:text-amber-500"
                  }`}
                  title={`Rate ${star} Star${star > 1 ? "s" : ""}`}
                >
                  ★
                </button>
              ))}
              {userRating > 0 && (
                <span className="ml-2 text-xs font-bold text-emerald-700">
                  Saved ({userRating}★)
                </span>
              )}
            </div>
          </div>

          {/* Section Breakdown Table */}
          {submittedAttempt.subjectBreakdown.length > 0 && (
            <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 font-black text-sm text-slate-900">
                Section-Wise Performance Breakdown
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="py-2.5 px-4">Section</th>
                      <th className="py-2.5 px-4">Score</th>
                      <th className="py-2.5 px-4">Accuracy</th>
                      <th className="py-2.5 px-4">Max Section Marks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {submittedAttempt.subjectBreakdown.map((sec, i) => (
                      <tr key={i} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-bold text-slate-900">{sec.subject}</td>
                        <td className="py-2.5 px-4 font-black text-red-600">{sec.score}</td>
                        <td className="py-2.5 px-4 font-bold text-emerald-700">{sec.accuracy}</td>
                        <td className="py-2.5 px-4 text-slate-500">{sec.topperScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Question-by-Question Answer Key Review */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <h2 className="text-sm font-black text-slate-900">
                Question Paper &amp; Answer Key Review ({reviewQuestions.length} Qs)
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                {(["all", "correct", "incorrect", "unattempted"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setReviewFilter(tab)}
                    className={`px-2.5 py-1 rounded border capitalize cursor-pointer transition ${
                      reviewFilter === tab
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:border-red-300"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {filteredReviewQuestions.map((rq, idx) => {
                const isUnattempted = rq.selectedOption === null;
                const isCorrect = !isUnattempted && rq.selectedOption === rq.correctOption;

                return (
                  <div
                    key={rq.id}
                    className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-black text-[10px]">
                          Q{idx + 1}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                          {rq.sectionName}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-black text-[10px] border ${
                            isUnattempted
                              ? "bg-slate-100 text-slate-600 border-slate-200"
                              : isCorrect
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          {isUnattempted
                            ? "Unattempted (0)"
                            : isCorrect
                              ? `Correct (+${rq.marks})`
                              : `Incorrect (-${rq.negativeMarks})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleBookmarkReview(rq.id)}
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold transition cursor-pointer ${
                            bookmarkedQIds.includes(rq.id)
                              ? "bg-red-600 text-white border-red-600"
                              : "bg-white text-slate-600 border-slate-200 hover:border-red-300"
                          }`}
                        >
                          {bookmarkedQIds.includes(rq.id) ? "★ Saved" : "Save"}
                        </button>
                      </div>
                    </div>

                    <p className="font-bold text-slate-900 text-sm leading-relaxed">
                      {rq.questionText}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {rq.options.map((opt, optIdx) => {
                        const label = getOptionLabel(optIdx);
                        const isRightAns = optIdx === rq.correctOption;
                        const isStudentChoice = optIdx === rq.selectedOption;

                        let boxClass = "bg-white border-slate-200 text-slate-700";
                        if (isRightAns) {
                          boxClass = "bg-emerald-50 border-emerald-400 text-emerald-900 font-bold";
                        } else if (isStudentChoice && !isRightAns) {
                          boxClass = "bg-red-50 border-red-400 text-red-900 font-bold";
                        }

                        return (
                          <div
                            key={label}
                            className={`px-3 py-2 rounded-md border flex items-center justify-between gap-2 ${boxClass}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-6 h-6 rounded text-[11px] font-black flex items-center justify-center shrink-0 ${
                                  isRightAns
                                    ? "bg-emerald-600 text-white"
                                    : isStudentChoice
                                      ? "bg-red-600 text-white"
                                      : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {label}
                              </span>
                              <span className="break-words">{opt}</span>
                            </div>
                            {isRightAns && (
                              <span className="text-[10px] font-black text-emerald-700 shrink-0">
                                &check; Correct
                              </span>
                            )}
                            {isStudentChoice && !isRightAns && (
                              <span className="text-[10px] font-black text-red-700 shrink-0">
                                &times; Your Ans
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {rq.explanation && rq.explanation.trim().length > 0 && (
                      <div className="p-3 rounded-md bg-blue-50/70 border border-blue-200 text-xs text-slate-800 space-y-1">
                        <div className="font-black text-blue-800 uppercase text-[10px]">
                          Solution / Explanation
                        </div>
                        <p className="leading-relaxed whitespace-pre-line break-words">
                          {rq.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // LIVE CBT EXAM RUNNER WORKSPACE
  const selectedOpt = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isWarningTime = secondsLeft <= 300; // last 5 mins

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-900">
      {/* Top CBT Exam Bar */}
      <header className="sticky top-0 z-30 bg-red-600 text-white shadow-md">
        <div className="px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded bg-white p-0.5 flex items-center justify-center shrink-0">
              <Image
                src="/logo.png"
                alt="Your Exams Test"
                width={24}
                height={24}
                className="w-6 h-6 object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-black truncate">{mockTest.title}</h1>
              <div className="text-[10px] text-red-100 font-semibold hidden sm:block truncate">
                {mockTest.category} &bull; {questions.length} Questions &bull; {mockTest.totalMarks} Marks
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {tabSwitchCount > 0 && (
              <span className="inline-flex items-center px-1.5 sm:px-2 py-1 rounded bg-amber-400 text-red-950 font-black text-[10px]">
                <span className="sm:hidden">⚠ {tabSwitchCount}</span>
                <span className="hidden sm:inline">Tab Alerts: {tabSwitchCount}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-md bg-red-700 hover:bg-red-800 text-white font-bold text-[11px] transition cursor-pointer flex items-center justify-center"
              title="Toggle Fullscreen Mode"
              aria-label="Toggle Fullscreen"
            >
              <svg className="w-4 h-4 sm:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d={
                    isFullscreen
                      ? "M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25"
                      : "M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
                  }
                />
              </svg>
              <span className="hidden sm:inline">
                {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              </span>
            </button>

            <div
              className={`px-2 sm:px-3 py-1.5 rounded-md font-mono font-black text-[11px] sm:text-sm flex items-center gap-1 sm:gap-1.5 shadow-inner ${
                isWarningTime
                  ? "bg-amber-300 text-red-900 animate-pulse"
                  : "bg-white text-red-600"
              }`}
            >
              <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>
                <span className="hidden sm:inline">Time Left: </span>
                {formatClock(secondsLeft)}
              </span>
            </div>

            {/* Mobile & Tablet Question Palette Toggle */}
            <button
              type="button"
              onClick={() => setIsPaletteOpen(true)}
              className="lg:hidden px-2 sm:px-2.5 py-1.5 rounded-md bg-white/15 hover:bg-white/25 border border-white/30 text-white font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer"
              aria-label="Open Question Palette"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 7h.01M13 12h4m-8 4h.01M13 16h4"
                />
              </svg>
              <span className="hidden sm:inline">Palette</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="hidden lg:inline-flex px-3.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer shadow-xs"
            >
              Submit Test
            </button>
          </div>
        </div>

        {/* Section Tabs Bar */}
        <div className="bg-red-700/90 px-3 sm:px-6 py-2 flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none text-xs">
          <span className="text-[10px] font-bold uppercase text-red-200 shrink-0 mr-1">
            Sections:
          </span>
          {sectionNames.map((secName) => {
            const isActiveSec = currentQuestion?.sectionName === secName;
            const secTotal = questions.filter((q) => q.sectionName === secName).length;
            return (
              <button
                key={secName}
                type="button"
                onClick={() => handleJumpSection(secName)}
                className={`px-2.5 sm:px-3 py-1 rounded font-bold whitespace-nowrap transition cursor-pointer text-[11px] sm:text-xs ${
                  isActiveSec
                    ? "bg-white text-red-700 shadow-2xs"
                    : "bg-red-800/70 text-red-100 hover:bg-red-800"
                }`}
              >
                {secName} ({secTotal})
              </button>
            );
          })}
        </div>
      </header>

      {/* Main 12-Col CBT Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 max-w-[1600px] w-full mx-auto bg-white shadow-sm">
        {/* Left: Question Statement & Options (8 cols desktop, full width mobile/tablet) */}
        <div className="lg:col-span-8 p-4 sm:p-6 pb-24 lg:pb-6 flex flex-col justify-between lg:border-r border-slate-200">
          {currentQuestion && (
            <div className="space-y-4 sm:space-y-5">
              {/* Question Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="px-2 sm:px-2.5 py-1 rounded bg-red-600 text-white font-black text-[11px] sm:text-xs">
                    Q {currentIdx + 1} / {questions.length}
                  </span>
                  <span className="text-[11px] sm:text-xs font-bold text-slate-500">
                    {currentQuestion.sectionName}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold">
                  <div className="inline-flex items-center rounded border border-slate-200 bg-slate-50 p-0.5 text-[10px]">
                    {(["sm", "md", "lg"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setFontScale(sz)}
                        className={`px-1.5 py-0.5 rounded font-black cursor-pointer transition ${
                          fontScale === sz
                            ? "bg-slate-900 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {sz === "sm" ? "A-" : sz === "md" ? "A" : "A+"}
                      </button>
                    ))}
                  </div>
                  <span className="px-1.5 sm:px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                    +{currentQuestion.marks} <span className="hidden sm:inline">Marks</span>
                  </span>
                  <span className="px-1.5 sm:px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
                    -{currentQuestion.negativeMarks} <span className="hidden sm:inline">Negative</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsPaletteOpen(true)}
                    className="lg:hidden px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                  >
                    Q Grid ({paletteCounts.answered}/{questions.length})
                  </button>
                </div>
              </div>

              {/* Question Statement */}
              <div
                className={`font-semibold text-slate-900 leading-relaxed whitespace-pre-line break-words ${
                  fontScale === "sm"
                    ? "text-sm sm:text-base"
                    : fontScale === "lg"
                      ? "text-lg sm:text-xl"
                      : "text-base sm:text-lg"
                }`}
              >
                {currentQuestion.questionText}
              </div>

              {/* Options List (Supports 4, 5, or 6 options A-F) */}
              <div className="space-y-2.5 pt-1 sm:pt-2">
                {currentQuestion.options.map((optText, optIdx) => {
                  const label = getOptionLabel(optIdx);
                  const isSelected = selectedOpt === optIdx;

                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleSelectOption(optIdx)}
                      className={`w-full text-left p-3 sm:p-3.5 min-h-[48px] rounded-lg border transition flex items-start gap-2.5 sm:gap-3 cursor-pointer ${
                        isSelected
                          ? "border-red-600 bg-red-50/70 text-red-950 font-bold shadow-2xs"
                          : "border-slate-200 bg-white hover:border-red-300 hover:bg-slate-50 text-slate-800 font-medium"
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-md font-black text-xs flex items-center justify-center shrink-0 transition ${
                          isSelected
                            ? "bg-red-600 text-white"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {label}
                      </span>
                      <span
                        className={`leading-relaxed pt-0.5 break-words ${
                          fontScale === "sm"
                            ? "text-xs sm:text-sm"
                            : fontScale === "lg"
                              ? "text-base sm:text-lg"
                              : "text-sm"
                        }`}
                      >
                        {optText}
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Mobile & Tablet Inline Question Actions (kept away from sticky bottom bar to avoid accidental taps) */}
              <div className="flex lg:hidden items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  disabled={selectedOpt === undefined && !markedIds[currentQuestion.id]}
                  onClick={handleClearResponse}
                  className="px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold text-xs cursor-pointer transition"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={handleMarkAndNext}
                  className="px-3 py-1.5 rounded-md border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs cursor-pointer transition"
                >
                  Mark for Review &amp; Next
                </button>
              </div>
            </div>
          )}

          {/* Bottom Controls (Single-row sticky bar on mobile/tablet, full 1-row footer on desktop) */}
          <div className="fixed lg:static bottom-0 left-0 right-0 z-20 bg-white border-t border-slate-200 px-3 py-2.5 sm:px-5 sm:py-3 lg:px-0 lg:py-0 lg:mt-8 lg:pt-4 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] lg:shadow-none flex items-center justify-between gap-2.5 text-xs">
            <div className="hidden lg:flex items-center gap-2">
              <button
                type="button"
                disabled={
                  !currentQuestion ||
                  (selectedOpt === undefined && !markedIds[currentQuestion.id])
                }
                onClick={handleClearResponse}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold cursor-pointer transition text-center"
              >
                Clear Response
              </button>
              <button
                type="button"
                onClick={handleMarkAndNext}
                className="px-3.5 py-2 rounded-md border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold cursor-pointer transition text-center"
              >
                Mark for Review &amp; Next
              </button>
            </div>

            <div className="grid grid-cols-2 lg:flex lg:items-center gap-2.5 w-full lg:w-auto lg:ml-auto">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => goToQuestion(currentIdx - 1)}
                className="w-full lg:w-auto px-3.5 py-2.5 lg:py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold cursor-pointer transition text-center"
              >
                &larr; Prev<span className="hidden sm:inline">ious</span>
              </button>
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="w-full lg:w-auto px-4 lg:px-5 py-2.5 lg:py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs cursor-pointer transition text-center"
              >
                {currentIdx + 1 === questions.length ? "Save & Finish" : "Save & Next →"}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile/Tablet Palette Drawer Backdrop */}
        {isPaletteOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
            onClick={() => setIsPaletteOpen(false)}
          />
        )}

        {/* Right: Responsive Question Palette (Slide-over drawer on mobile/tablet, 4-col sidebar on desktop) */}
        <aside
          className={`${
            isPaletteOpen
              ? "fixed inset-y-0 right-0 z-50 w-[88vw] max-w-[360px] flex shadow-2xl border-l border-slate-200 animate-in slide-in-from-right duration-200 lg:static lg:z-auto lg:w-auto lg:max-w-none lg:shadow-none lg:border-l-0"
              : "hidden lg:flex"
          } lg:col-span-4 bg-slate-50 p-4 sm:p-5 flex-col justify-between gap-4 overflow-y-auto`}
        >
          <div className="space-y-4">
            {/* Mobile & Tablet Drawer Header */}
            <div className="flex lg:hidden items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-black text-slate-900">Question Palette</h2>
                <p className="text-[10px] text-slate-500">Tap any number to jump directly</p>
              </div>
              <button
                type="button"
                onClick={() => setIsPaletteOpen(false)}
                className="w-8 h-8 rounded-md bg-white border border-slate-200 text-slate-600 hover:text-red-600 font-bold text-base flex items-center justify-center cursor-pointer"
                aria-label="Close Question Palette"
              >
                &times;
              </button>
            </div>

            {/* Candidate Pill */}
            <div className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-400">Candidate</div>
                <div className="text-xs font-black text-slate-900 truncate">{studentName}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
                Live Exam Mode
              </span>
            </div>

            {/* Color Status Legend */}
            <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold text-slate-700 bg-white p-3 rounded-lg border border-slate-200">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded bg-emerald-600 text-white font-black flex items-center justify-center text-[10px] shrink-0">
                  {paletteCounts.answered}
                </span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded bg-red-600 text-white font-black flex items-center justify-center text-[10px] shrink-0">
                  {paletteCounts.notAnswered}
                </span>
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded bg-purple-600 text-white font-black flex items-center justify-center text-[10px] shrink-0">
                  {paletteCounts.review}
                </span>
                <span>Marked Review</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded bg-slate-200 text-slate-700 font-black flex items-center justify-center text-[10px] shrink-0">
                  {paletteCounts.notVisited}
                </span>
                <span>Not Visited</span>
              </div>
            </div>

            {/* Palette Question Grid with Section Scope Filter */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-black text-slate-700">
                  Question Palette
                </div>
                <div className="inline-flex rounded border border-slate-200 bg-white p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPaletteScope("all")}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      paletteScope === "all" ? "bg-red-600 text-white" : "text-slate-600"
                    }`}
                  >
                    All ({questions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaletteScope("section")}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      paletteScope === "section" ? "bg-red-600 text-white" : "text-slate-600"
                    }`}
                  >
                    Section
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2 max-h-[45vh] lg:max-h-[340px] overflow-y-auto p-1">
                {questions.map((q, idx) => {
                  if (
                    paletteScope === "section" &&
                    currentQuestion &&
                    q.sectionName !== currentQuestion.sectionName
                  ) {
                    return null;
                  }
                  const hasAns = answers[q.id] !== undefined;
                  const isMarked = Boolean(markedIds[q.id]);
                  const isVisited = Boolean(visitedIds[q.id]);
                  const isCurrent = idx === currentIdx;

                  let btnClass = "bg-white text-slate-700 border border-slate-300 hover:border-red-400";
                  if (isMarked) {
                    btnClass = "bg-purple-600 text-white border border-purple-700";
                  } else if (hasAns) {
                    btnClass = "bg-emerald-600 text-white border border-emerald-700";
                  } else if (isVisited) {
                    btnClass = "bg-red-600 text-white border border-red-700";
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToQuestion(idx)}
                      className={`relative h-10 sm:h-9 rounded-md font-black text-xs flex items-center justify-center transition cursor-pointer ${btnClass} ${
                        isCurrent ? "ring-2 ring-slate-900 ring-offset-1" : ""
                      }`}
                    >
                      {String(idx + 1).padStart(2, "0")}
                      {isMarked && hasAns && (
                        <span
                          title="Answered & Marked for Review"
                          className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white"
                        ></span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsPaletteOpen(false);
              setShowSubmitConfirm(true);
            }}
            className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-sm transition cursor-pointer shrink-0"
          >
            Submit Final Exam
          </button>
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 text-xs animate-in slide-in-from-bottom sm:zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">Confirm Exam Submission</h3>
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="text-slate-400 hover:text-red-600 font-bold text-lg cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                  Answered
                </span>
                <span className="text-lg font-black text-emerald-800">{paletteCounts.answered}</span>
              </div>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                <span className="text-[10px] font-bold uppercase text-red-700 block">
                  Not Answered
                </span>
                <span className="text-lg font-black text-red-800">
                  {paletteCounts.notAnswered + paletteCounts.notVisited}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-purple-50 border border-purple-200">
                <span className="text-[10px] font-bold uppercase text-purple-700 block">
                  Marked Review
                </span>
                <span className="text-lg font-black text-purple-800">{paletteCounts.review}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">
                  Time Remaining
                </span>
                <span className="text-lg font-black text-slate-900 font-mono">
                  {formatClock(secondsLeft)}
                </span>
              </div>
            </div>

            <p className="text-slate-600 leading-relaxed">
              Once submitted, your answers will be evaluated and saved to MySQL database along with your scorecard and All India Rank.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                disabled={isSubmitting}
                className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
              >
                Resume Exam
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleSubmitExam()}
                className="flex-1 sm:flex-none px-5 py-2.5 sm:py-2 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold shadow-xs cursor-pointer transition"
              >
                {isSubmitting ? "Submitting..." : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LiveCbtExamPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs font-bold text-slate-500">
          Loading CBT Examination Arena...
        </div>
      }
    >
      <LiveCbtExamContent />
    </Suspense>
  );
}
