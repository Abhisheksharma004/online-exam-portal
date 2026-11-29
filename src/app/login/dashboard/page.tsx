"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ExamCategory, MockTest } from "@/types/exam";
import { toast } from "@/components/ToastProvider";

type StudentNavSection =
  | "overview"
  | "my-tests"
  | "all-tests"
  | "live-cbt"
  | "analytics"
  | "solutions"
  | "bookmarks"
  | "subscription"
  | "settings";

interface AttemptRecord {
  id: string;
  testId: string;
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

interface BookmarkedQuestionRecord {
  bookmarkId: number;
  questionId: number;
  sectionName: string;
  questionText: string;
  options: string[];
  correctOption: number;
  mockTestId: number;
  mockTestTitle: string;
  categoryCode: string;
  createdAt: string;
}

interface AttemptReviewQuestion {
  id: number;
  sectionName: string;
  questionText: string;
  options: string[];
  correctOption: number;
  selectedOption: number | null;
  marks: number;
  negativeMarks: number;
}

export default function StudentDashboardPage() {
  const router = useRouter();
  // Navigation State
  const [activeSection, setActiveSection] = useState<StudentNavSection>("overview");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Student Profile State (Static initial state prevents SSR hydration mismatch)
  const [studentProfile, setStudentProfile] = useState({
    name: "Aspirant",
    email: "aspirant@yourexamstest.com",
    phone: "",
    targetExam: "SSC CGL & Railway NTPC",
    passTier: "1-Year Ultimate Pass",
    streakDays: 14,
    airGoal: 200,
    isProfileCompleted: false,
    highestQualification: "",
    streamSpecialization: "",
    collegeUniversity: "",
    passingYear: "2024",
    scorePercentage: "",
    addressLine: "",
    city: "",
    state: "Delhi",
    pincode: "",
  });

  // Complete Profile Modal & Form State
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    highestQualification: "Bachelor's Degree (Graduation)",
    streamSpecialization: "",
    collegeUniversity: "",
    passingYear: "2024",
    scorePercentage: "",
    addressLine: "",
    city: "",
    state: "Delhi",
    pincode: "",
  });

  // Tests Search & Filter + Live Categories & Tests from MySQL
  const [dbCategories, setDbCategories] = useState<ExamCategory[]>([]);
  const [liveMockTests, setLiveMockTests] = useState<MockTest[]>([]);
  const [testCategory, setTestCategory] = useState("ALL");
  const [testSearch, setTestSearch] = useState("");
  const [testStatusFilter, setTestStatusFilter] = useState<"all" | "free" | "attempted">("all");
  const [allTestsCategory, setAllTestsCategory] = useState("ALL");
  const [allTestsSearch, setAllTestsSearch] = useState("");
  const [allTestsTier, setAllTestsTier] = useState<"all" | "free" | "pro">("all");
  const [enrolledTestKeys, setEnrolledTestKeys] = useState<string[]>([]);
  const [enrollingTestKey, setEnrollingTestKey] = useState<string | null>(null);
  // Real Attempt History, Bookmarks & Attempt Review State (Synced from MySQL)
  const [attemptHistory, setAttemptHistory] = useState<AttemptRecord[]>([]);
  const [savedBookmarks, setSavedBookmarks] = useState<BookmarkedQuestionRecord[]>([]);
  const [bookmarkedQuestionIds, setBookmarkedQuestionIds] = useState<number[]>([]);
  const [selectedSolutionAttemptId, setSelectedSolutionAttemptId] = useState<string>("");
  const [solutionReviewQuestions, setSolutionReviewQuestions] = useState<AttemptReviewQuestion[]>([]);
  const [solutionAttemptMeta, setSolutionAttemptMeta] = useState<AttemptRecord | null>(null);
  const [solutionLoading, setSolutionLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let initialReviewLoaded = false;

    const fetchStudentCatalog = () => {
      Promise.all([
        fetch("/api/exam-categories", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/mock-tests", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch("/api/student/enrollments", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/student/attempts", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch("/api/student/bookmarks", { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : null
        ),
      ])
        .then(([catData, testsData, enrollData, attData, bmData]) => {
          if (!isMounted) return;
          if (catData?.success && Array.isArray(catData.categories)) {
            setDbCategories(catData.categories);
          }
          if (testsData?.success && Array.isArray(testsData.tests)) {
            setLiveMockTests(testsData.tests);
          }
          if (enrollData?.success && Array.isArray(enrollData.enrolledTestIds)) {
            setEnrolledTestKeys(enrollData.enrolledTestIds.map((id: number) => String(id)));
          }
          if (attData?.success && Array.isArray(attData.attempts)) {
            setAttemptHistory(attData.attempts);
            if (!initialReviewLoaded && attData.attempts.length > 0) {
              initialReviewLoaded = true;
              const latestAtt = attData.attempts[0] as AttemptRecord;
              setSelectedSolutionAttemptId(latestAtt.id);
              fetch(`/api/student/attempts?attemptId=${encodeURIComponent(latestAtt.id)}`, {
                cache: "no-store",
              })
                .then((r) => (r.ok ? r.json() : null))
                .then((revData) => {
                  if (!isMounted || !revData?.success) return;
                  if (Array.isArray(revData.reviewQuestions)) {
                    setSolutionReviewQuestions(revData.reviewQuestions);
                  }
                  if (revData.attempt) {
                    setSolutionAttemptMeta(revData.attempt);
                  }
                })
                .catch(() => {
                  // safe fallback
                });
            }
          }
          if (bmData?.success) {
            if (Array.isArray(bmData.bookmarks)) {
              setSavedBookmarks(bmData.bookmarks);
            }
            if (Array.isArray(bmData.bookmarkedQuestionIds)) {
              setBookmarkedQuestionIds(bmData.bookmarkedQuestionIds);
            }
          }
        })
        .catch(() => {
          // safe fallback
        });
    };

    const initTimer = setTimeout(fetchStudentCatalog, 0);
    const pollInterval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchStudentCatalog();
      }
    }, 10000);
    const handleFocus = () => fetchStudentCatalog();
    window.addEventListener("focus", handleFocus);

    return () => {
      isMounted = false;
      clearTimeout(initTimer);
      clearInterval(pollInterval);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  // Modals & Interactive States
  const [selectedScorecard, setSelectedScorecard] = useState<AttemptRecord | null>(null);
  const [testToStart, setTestToStart] = useState<MockTest | null>(null);
  const [selectedSolutionSubject, setSelectedSolutionSubject] = useState("ALL");

  const showToast = (msg: string) => {
    toast.success(msg);
  };

  // Sync candidate profile and verify authenticated session on client mount
  useEffect(() => {
    let isMounted = true;

    // 1. Instantly read cached profile from localStorage on client
    const cachedTimer = setTimeout(() => {
      try {
        const cachedName = localStorage.getItem("yet_student_name");
        const cachedEmail = localStorage.getItem("yet_student_email");
        const cachedTarget = localStorage.getItem("yet_student_target");
        const cachedCompleted = localStorage.getItem("yet_student_profile_completed");
        const cachedCity = localStorage.getItem("yet_student_city");
        const cachedState = localStorage.getItem("yet_student_state");

        if (cachedName && isMounted) {
          setStudentProfile((prev) => ({
            ...prev,
            name: cachedName,
            email: cachedEmail || prev.email,
            targetExam: cachedTarget || prev.targetExam,
            isProfileCompleted: cachedCompleted === "true",
            city: cachedCity || prev.city,
            state: cachedState || prev.state,
          }));
        }
      } catch {
        // safe fallback
      }
    }, 0);

    // 2. Verify with backend session
    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => controller.abort(), 3000);

    fetch("/api/student/me", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error("Unauthorized");
        }
        return res.json();
      })
      .then((data) => {
        clearTimeout(timeoutTimer);
        if (!isMounted) return;
        if (data && data.authenticated && data.user) {
          const isComp = Boolean(data.user.isProfileCompleted);
          setStudentProfile((prev) => ({
            ...prev,
            name: data.user.name || prev.name,
            email: data.user.email || prev.email,
            phone: data.user.phone || prev.phone,
            targetExam: data.user.targetExam || prev.targetExam,
            passTier: data.user.passTier || prev.passTier,
            isProfileCompleted: isComp,
            highestQualification: data.user.highestQualification || prev.highestQualification,
            streamSpecialization: data.user.streamSpecialization || prev.streamSpecialization,
            collegeUniversity: data.user.collegeUniversity || prev.collegeUniversity,
            passingYear: data.user.passingYear || prev.passingYear,
            scorePercentage: data.user.scorePercentage || prev.scorePercentage,
            addressLine: data.user.addressLine || prev.addressLine,
            city: data.user.city || prev.city,
            state: data.user.state || prev.state,
            pincode: data.user.pincode || prev.pincode,
          }));

          setProfileForm((prev) => ({
            ...prev,
            highestQualification: data.user.highestQualification || prev.highestQualification,
            streamSpecialization: data.user.streamSpecialization || prev.streamSpecialization,
            collegeUniversity: data.user.collegeUniversity || prev.collegeUniversity,
            passingYear: data.user.passingYear || prev.passingYear,
            scorePercentage: data.user.scorePercentage || prev.scorePercentage,
            addressLine: data.user.addressLine || prev.addressLine,
            city: data.user.city || prev.city,
            state: data.user.state || prev.state,
            pincode: data.user.pincode || prev.pincode,
          }));

          try {
            localStorage.setItem("yet_student_name", data.user.name);
            localStorage.setItem("yet_student_email", data.user.email);
            if (data.user.phone) localStorage.setItem("yet_student_phone", data.user.phone);
            if (data.user.targetExam) localStorage.setItem("yet_student_target", data.user.targetExam);
            if (isComp) localStorage.setItem("yet_student_profile_completed", "true");
          } catch {
            // safe fallback
          }
        } else {
          throw new Error("No session");
        }
      })
      .catch((err: unknown) => {
        clearTimeout(timeoutTimer);
        if (!isMounted) return;
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        try {
          const cached = localStorage.getItem("yet_student_name");
          if (!cached) {
            localStorage.removeItem("yet_student_name");
            localStorage.removeItem("yet_student_email");
            localStorage.removeItem("yet_student_phone");
            localStorage.removeItem("yet_student_target");
            sessionStorage.clear();
            window.location.replace("/login");
          }
        } catch {
          // safe fallback
        }
      });

    const handleStorage = () => {
      try {
        const cached = localStorage.getItem("yet_student_name");
        if (cached) {
          setStudentProfile((prev) => ({
            ...prev,
            name: cached,
            email: `${cached.toLowerCase().replace(/[^a-z0-9]/g, "")}@gmail.com`,
          }));
        }
      } catch {
        // safe fallback
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => {
      isMounted = false;
      clearTimeout(cachedTimer);
      clearTimeout(timeoutTimer);
      controller.abort();
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  // Live All India Mock Test Arena
  const liveMockEvent = {
    title: "All India SSC CGL 2026 Tier-1 Super Mega Mock (Live National CBT)",
    registeredAspirants: 48920,
    startTime: "Today, 08:00 PM IST",
    status: "Live in 2h 28m",
    totalMarks: 200,
    questions: 100,
    timeMinutes: 60,
    prizePool: "Top 50 Rankers get 100% Scholarship + Test Pass Ultimate Free",
  };

  // Top Rankers Leaderboard
  const liveLeaderboard = [
    { rank: 1, name: "Aditya Verma", state: "Uttar Pradesh", score: "194.5 / 200", accuracy: "98.2%", time: "52m" },
    { rank: 2, name: "Sneha Mukherjee", state: "West Bengal", score: "191.0 / 200", accuracy: "97.5%", time: "54m" },
    { rank: 3, name: "Rahul Deshmukh", state: "Maharashtra", score: "188.5 / 200", accuracy: "96.8%", time: "53m" },
    { rank: 4, name: "Pooja Sharma (You)", state: "Delhi NCR", score: "184.0 / 200", accuracy: "95.0%", time: "55m", isYou: true },
    { rank: 5, name: "Aman Preet Singh", state: "Punjab", score: "182.5 / 200", accuracy: "94.2%", time: "57m" },
  ];

  // Real MySQL Bookmark Toggle
  const toggleBookmark = async (questionId: number) => {
    try {
      const res = await fetch("/api/student/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to update bookmark.");
        return;
      }
      if (Array.isArray(data.bookmarks)) {
        setSavedBookmarks(data.bookmarks);
      }
      if (Array.isArray(data.bookmarkedQuestionIds)) {
        setBookmarkedQuestionIds(data.bookmarkedQuestionIds);
      }
      toast.success(data.bookmarked ? "Question saved to Tricky Bookmarks!" : "Question removed from bookmarks.");
    } catch {
      toast.error("Network error while saving bookmark.");
    }
  };

  // Load real question-by-question review for a submitted attempt
  const loadAttemptSolutions = async (attemptId: string) => {
    if (!attemptId) return;
    setSelectedSolutionAttemptId(attemptId);
    setSelectedSolutionSubject("ALL");
    setSolutionLoading(true);
    try {
      const res = await fetch(`/api/student/attempts?attemptId=${encodeURIComponent(attemptId)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSolutionReviewQuestions(Array.isArray(data.reviewQuestions) ? data.reviewQuestions : []);
        setSolutionAttemptMeta(data.attempt || null);
      } else {
        toast.error(data.error || "Unable to load attempt solutions.");
      }
    } catch {
      toast.error("Failed to fetch attempt solutions.");
    } finally {
      setSolutionLoading(false);
    }
  };

  const handleOpenSolutions = (attemptId?: string) => {
    setActiveSection("solutions");
    const targetId = attemptId || selectedSolutionAttemptId || attemptHistory[0]?.id;
    if (targetId) {
      void loadAttemptSolutions(targetId);
    }
  };

  // Complete Student Logout Handler
  const handleLogout = async () => {
    try {
      await fetch("/api/student/logout", { method: "POST" });
    } catch (err) {
      console.error("Student logout request failed:", err);
    }
    try {
      localStorage.removeItem("yet_student_name");
      localStorage.removeItem("yet_student_email");
      localStorage.removeItem("yet_student_phone");
      localStorage.removeItem("yet_student_target");
      sessionStorage.clear();
    } catch {
      // safe fallback
    }
    // Hard navigate to completely reset memory cache and session
    window.location.replace("/login");
  };

  // Complete Profile Handler (Educational & Address submission)
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!profileForm.highestQualification) {
      toast.error("Please select your highest educational qualification.");
      return;
    }
    if (!profileForm.streamSpecialization.trim()) {
      toast.error("Please enter your stream or specialization.");
      return;
    }
    if (!profileForm.collegeUniversity.trim()) {
      toast.error("Please enter your College / University / Board name.");
      return;
    }
    if (!profileForm.addressLine.trim()) {
      toast.error("Please enter your address.");
      return;
    }
    if (!profileForm.city.trim()) {
      toast.error("Please enter your city / district.");
      return;
    }
    if (!profileForm.state.trim()) {
      toast.error("Please select your state.");
      return;
    }
    if (!profileForm.pincode.trim() || profileForm.pincode.trim().length < 6) {
      toast.error("Please enter a valid 6-digit PIN code.");
      return;
    }

    setIsSavingProfile(true);

    try {
      const res = await fetch("/api/student/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileForm),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to update profile details. Please try again.");
        setIsSavingProfile(false);
        return;
      }

      setStudentProfile((prev) => ({
        ...prev,
        isProfileCompleted: true,
        highestQualification: profileForm.highestQualification,
        streamSpecialization: profileForm.streamSpecialization,
        collegeUniversity: profileForm.collegeUniversity,
        passingYear: profileForm.passingYear,
        scorePercentage: profileForm.scorePercentage,
        addressLine: profileForm.addressLine,
        city: profileForm.city,
        state: profileForm.state,
        pincode: profileForm.pincode,
      }));

      try {
        localStorage.setItem("yet_student_profile_completed", "true");
        localStorage.setItem("yet_student_city", profileForm.city);
        localStorage.setItem("yet_student_state", profileForm.state);
      } catch {
        // safe fallback
      }

      setIsSavingProfile(false);
      setIsProfileModalOpen(false);
      toast.success("Profile completed successfully! 🎓 All India rank eligibility unlocked.");
    } catch (err: unknown) {
      console.error("Profile save error:", err);
      toast.error("Failed to connect to server. Please try again.");
      setIsSavingProfile(false);
    }
  };

  const handleEnrollTest = async (test: MockTest) => {
    const testKey = String(test.dbId ?? test.id);
    const numericId = Number(test.dbId ?? test.id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      toast.error("Cannot enroll: invalid mock test ID.");
      return;
    }

    setEnrollingTestKey(testKey);
    try {
      const res = await fetch("/api/student/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockTestId: numericId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to enroll in mock test.");
      }

      if (Array.isArray(data.enrolledTestIds)) {
        setEnrolledTestKeys(data.enrolledTestIds.map((id: number) => String(id)));
      } else {
        setEnrolledTestKeys((prev) =>
          prev.includes(testKey) ? prev : [...prev, testKey]
        );
      }

      if (!data.alreadyEnrolled) {
        setLiveMockTests((prev) =>
          prev.map((t) =>
            String(t.dbId ?? t.id) === testKey
              ? { ...t, enrolledCount: (t.enrolledCount ?? 0) + 1 }
              : t
          )
        );
      }

      showToast(
        data.alreadyEnrolled
          ? `Already enrolled in "${test.title}".`
          : `Enrolled in "${test.title}"!`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to enroll in mock test.");
    } finally {
      setEnrollingTestKey(null);
    }
  };

  // Student's Enrolled Mock Tests (Synced from MySQL)
  const enrolledMyTests = liveMockTests.filter((test) =>
    enrolledTestKeys.includes(String(test.dbId ?? test.id))
  );

  // Filtered My Mock Tests
  const filteredTests = enrolledMyTests.filter((test) => {
    const matchesCategory = testCategory === "ALL" || test.category === testCategory;
    const matchesQuery =
      test.title.toLowerCase().includes(testSearch.toLowerCase()) ||
      test.examName.toLowerCase().includes(testSearch.toLowerCase());
    const matchesStatus =
      testStatusFilter === "all"
        ? true
        : testStatusFilter === "free"
        ? test.isFree
        : attemptHistory.some((att) => att.testId === test.id);
    return matchesCategory && matchesQuery && matchesStatus;
  });

  // Only mock tests that already have questions saved in MySQL
  const readyMockTests = liveMockTests.filter(
    (test) => (test.savedQuestionsCount || 0) > 0
  );

  const allTestsFiltered = readyMockTests.filter((test) => {
    const matchesCategory =
      allTestsCategory === "ALL" || test.category === allTestsCategory;
    const q = allTestsSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      test.title.toLowerCase().includes(q) ||
      test.examName.toLowerCase().includes(q) ||
      test.category.toLowerCase().includes(q);
    const matchesTier =
      allTestsTier === "all"
        ? true
        : allTestsTier === "free"
          ? test.isFree
          : !test.isFree;
    return matchesCategory && matchesQuery && matchesTier;
  });

  // Derived Real Analytics Metrics from Submitted Attempts
  const totalAttemptsCount = attemptHistory.length;
  const avgAccuracy =
    totalAttemptsCount > 0
      ? Number(
          (attemptHistory.reduce((sum, a) => sum + a.accuracy, 0) / totalAttemptsCount).toFixed(1)
        )
      : 0;
  const avgTimeMinutes =
    totalAttemptsCount > 0
      ? Math.round(
          attemptHistory.reduce((sum, a) => sum + a.timeSpentMinutes, 0) / totalAttemptsCount
        )
      : 0;
  const bestRankAttempt =
    totalAttemptsCount > 0
      ? attemptHistory.reduce(
          (best, cur) => (cur.airRank < best.airRank ? cur : best),
          attemptHistory[0]
        )
      : null;
  const avgScoreNumeric =
    totalAttemptsCount > 0
      ? Number(
          (attemptHistory.reduce((sum, a) => sum + a.score, 0) / totalAttemptsCount).toFixed(1)
        )
      : 0;
  const avgTotalMarks =
    totalAttemptsCount > 0
      ? Math.round(attemptHistory.reduce((sum, a) => sum + a.totalMarks, 0) / totalAttemptsCount)
      : 0;
  const totalCorrectAll = attemptHistory.reduce((sum, a) => sum + a.correctCount, 0);
  const totalIncorrectAll = attemptHistory.reduce((sum, a) => sum + a.incorrectCount, 0);
  const totalAnsweredAll = totalCorrectAll + totalIncorrectAll;

  const sectionAccAccumulator = new Map<
    string,
    { earned: number; total: number; accuracySum: number; count: number }
  >();
  attemptHistory.forEach((att) => {
    att.subjectBreakdown.forEach((sub) => {
      const [earnedStr, totalStr] = String(sub.score || "0/0").split("/");
      const earned = parseFloat(earnedStr) || 0;
      const total = parseFloat(totalStr) || 0;
      const accNum = parseFloat(String(sub.accuracy || "0").replace("%", "")) || 0;
      const prev = sectionAccAccumulator.get(sub.subject) || {
        earned: 0,
        total: 0,
        accuracySum: 0,
        count: 0,
      };
      sectionAccAccumulator.set(sub.subject, {
        earned: prev.earned + earned,
        total: prev.total + total,
        accuracySum: prev.accuracySum + accNum,
        count: prev.count + 1,
      });
    });
  });

  const sectionAnalytics = Array.from(sectionAccAccumulator.entries()).map(([subject, stat]) => ({
    subject,
    avgAccuracy: Math.round(stat.accuracySum / Math.max(1, stat.count)),
    avgScoreLabel: `${(stat.earned / Math.max(1, stat.count)).toFixed(1)}/${Math.round(
      stat.total / Math.max(1, stat.count)
    )}`,
    attemptsCount: stat.count,
  }));
  const strongSections = sectionAnalytics.filter((s) => s.avgAccuracy >= 75);
  const weakSections = sectionAnalytics.filter((s) => s.avgAccuracy < 75);
  const solutionSubjectsList = Array.from(
    new Set(solutionReviewQuestions.map((q) => q.sectionName).filter(Boolean))
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-gray-900 selection:bg-red-100 selection:text-red-700">
      {/* =========================================================================
          1. TOP STUDENT NAVIGATION HEADER (Clean full-width bar matching portal style)
      ========================================================================== */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
        <div className="w-full px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            {/* Left: Brand & Desktop Collapse */}
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Brand Logo Link */}
              <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-red-600 p-1 sm:p-1.5 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform shrink-0">
                  <Image
                    src="/logo.png"
                    alt="Your Exams Test Logo"
                    width={28}
                    height={28}
                    priority
                    className="w-4 h-4 sm:w-5 sm:h-5 object-contain brightness-0 invert"
                  />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="text-xs sm:text-base font-black tracking-tight text-gray-900 leading-none truncate">
                    YOUR EXAMS TEST
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-bold text-red-600 tracking-wider uppercase mt-0.5 sm:mt-1 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                    <span className="truncate">Student Portal</span>
                  </div>
                </div>
              </Link>

              {/* Vertical Divider */}
              <div className="h-6 w-px bg-slate-200 hidden lg:block mx-1"></div>

              {/* Desktop Sidebar Collapse Toggle (Icon only, After Logo) */}
              <button
                type="button"
                onClick={() => setIsCollapsed(!isCollapsed)}
                className="hidden lg:flex w-8 h-8 items-center justify-center rounded-md text-slate-600 hover:text-red-600 hover:bg-red-50 border border-slate-200 transition cursor-pointer"
                title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
                aria-label="Toggle Sidebar Collapse"
              >
                <svg
                  className={`w-4 h-4 transition-transform duration-200 ${isCollapsed ? "rotate-180" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                </svg>
              </button>
            </div>

            {/* Center: Aspirant Study Status Pill */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-md bg-red-50/70 border border-red-200 text-xs font-semibold text-red-800">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
              </span>
              <span>Target: {studentProfile.targetExam}</span>
              <span className="text-gray-300">|</span>
              <span className="text-red-700 font-bold flex items-center gap-1">
                <span>{studentProfile.streakDays} Days Study Streak</span>
                <span className="text-[11px] font-bold text-amber-600">⚡</span>
              </span>
            </div>

            {/* Right: Quick Actions & Profile */}
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              {/* Profile Completion Warning Pill (visible until profile completed) */}
              {!studentProfile.isProfileCompleted && (
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 transition cursor-pointer shrink-0 shadow-2xs"
                  title="Complete Educational and Address details"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Complete Profile</span>
                </button>
              )}

              {/* Mobile Compact Study Streak Badge (md:hidden) */}
              <div
                className="flex md:hidden items-center gap-1 px-2 py-1 rounded-md bg-red-50 border border-red-200 text-[11px] font-bold text-red-700 shrink-0"
                title={`${studentProfile.streakDays} Days Study Streak`}
              >
                <span className="text-amber-500">⚡</span>
                <span>{studentProfile.streakDays}d</span>
              </div>

              {/* Notifications Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(!notificationsOpen)}
                  className="w-8 h-8 rounded-md border border-gray-200 hover:border-red-200 hover:bg-red-50 flex items-center justify-center text-gray-600 hover:text-red-600 transition cursor-pointer relative"
                  aria-label="View Student Notifications"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-red-600"></span>
                </button>

                {notificationsOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-gray-200 rounded-lg shadow-xl py-3 px-4 z-50 animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                      <span className="text-xs font-bold text-gray-900 uppercase">Test Notifications (3)</span>
                      <button
                        type="button"
                        onClick={() => setNotificationsOpen(false)}
                        className="text-[11px] text-red-600 font-semibold hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                    <div className="py-2 space-y-2 text-xs">
                      <div className="p-2 rounded-md bg-red-50/70 border border-red-100">
                        <div className="font-bold text-red-700">All India Mega Mock Starting</div>
                        <div className="text-[11px] text-gray-600 mt-0.5">
                          SSC CGL 2026 Tier-1 National CBT begins at 08:00 PM IST today.
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1">15 mins ago</div>
                      </div>
                      <div className="p-2 rounded-md bg-emerald-50/70 border border-emerald-100">
                        <div className="font-bold text-emerald-700">Scorecard Published</div>
                        <div className="text-[11px] text-gray-600 mt-0.5">
                          Your AIR rank in RRB NTPC Mock 01 is #142 (98.65% Percentile).
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1">2 hours ago</div>
                      </div>
                      <div className="p-2 rounded-md bg-amber-50/70 border border-amber-100">
                        <div className="font-bold text-amber-800">Weekly Weak-Area Report</div>
                        <div className="text-[11px] text-gray-600 mt-0.5">
                          Practice 15 questions on Compound Interest to boost accuracy by +12%.
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1">1 day ago</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Student Profile Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                  className="flex items-center gap-2 p-1 rounded-md border border-gray-200 hover:border-red-200 hover:bg-red-50 transition cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-md bg-gradient-to-br from-red-600 to-red-800 text-white font-black text-xs flex items-center justify-center shadow-xs">
                    {studentProfile.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="hidden xl:block text-left text-xs pr-1">
                    <div className="font-bold text-gray-900 leading-tight max-w-[140px] truncate">{studentProfile.name}</div>
                    <div className="text-[10px] text-gray-500">{studentProfile.passTier}</div>
                  </div>
                  <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-gray-200 rounded-lg shadow-xl py-2 px-3 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                    <div className="pb-2 border-b border-gray-100">
                      <div className="font-bold text-gray-900 truncate">{studentProfile.name}</div>
                      <div className="text-[11px] text-gray-500 truncate">{studentProfile.email}</div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                          {studentProfile.passTier}
                        </span>
                        <span className="text-[10px] text-gray-400">AIR Target: #{studentProfile.airGoal}</span>
                      </div>
                    </div>
                    <div className="py-2 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("settings");
                          setProfileMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-gray-50 font-semibold text-gray-700 flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                        <span>Aspirant Profile &amp; Goals</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("subscription");
                          setProfileMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-gray-50 font-semibold text-gray-700 flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                        </svg>
                        <span>Manage Test Pass &amp; Invoices</span>
                      </button>
                      <Link
                        href="/"
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-gray-50 font-semibold text-gray-700 flex items-center gap-2"
                      >
                        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                        </svg>
                        <span>Public Portal Home</span>
                      </Link>
                    </div>
                    <div className="pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full text-left px-2 py-1.5 rounded-md text-red-600 hover:bg-red-50 font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                        <span>Sign Out Aspirant</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* =========================================================================
          2. MAIN BODY: SIDEBAR + DASHBOARD CONTENT (Edge-to-edge docking)
      ========================================================================== */}
      <div className="flex-1 flex w-full">
        {/* Left Vertical Sidebar (Desktop & Mobile Collapsible) */}
        <aside
          className={`fixed lg:sticky top-0 lg:top-16 z-50 lg:z-30 h-screen lg:h-[calc(100vh-4rem)] w-72 sm:w-80 lg:w-60 shrink-0 bg-white border-r border-slate-200 p-3 sm:p-2.5 flex flex-col justify-between transition-transform duration-200 ease-in-out shadow-2xl lg:shadow-none overflow-y-auto ${
            isSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          } ${isCollapsed ? "lg:w-[68px]" : "lg:w-60"}`}
        >
          <div>
            {/* Mobile Drawer Header: Candidate Profile & Close Button */}
            <div className="lg:hidden pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-red-600 to-red-800 text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0">
                  {studentProfile.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-xs truncate">{studentProfile.name}</div>
                  <div className="text-[10px] text-red-600 font-semibold truncate">{studentProfile.targetExam}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className="w-7 h-7 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold cursor-pointer shrink-0"
                aria-label="Close Navigation Drawer"
              >
                ✕
              </button>
            </div>

            <nav className="space-y-1 text-xs font-bold">
              {/* 1. Overview */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("overview");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
                } ${
                  activeSection === "overview"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "Dashboard Overview" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
                {!isCollapsed && <span>Dashboard Overview</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Dashboard Overview
                  </div>
                )}
              </button>

              {/* 2. My Mock Tests */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("my-tests");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "justify-between px-2.5 py-2"
                } ${
                  activeSection === "my-tests"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "My Mock Tests" : undefined}
              >
                <div className={`flex items-center ${isCollapsed ? "justify-center" : "gap-2.5"}`}>
                  <div className="relative">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    {isCollapsed && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-600"></span>
                    )}
                  </div>
                  {!isCollapsed && <span>My Mock Tests</span>}
                </div>
                {!isCollapsed && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-black ${
                      activeSection === "my-tests" ? "bg-white/20 text-white" : "bg-red-50 text-red-600"
                    }`}
                  >
                    {enrolledMyTests.length}
                  </span>
                )}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    My Mock Tests ({enrolledMyTests.length})
                  </div>
                )}
              </button>

              {/* 3. All Mock Test */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("all-tests");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "justify-between px-2.5 py-2"
                } ${
                  activeSection === "all-tests"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "All Mock Test" : undefined}
              >
                <div className={`flex items-center ${isCollapsed ? "justify-center" : "gap-2.5"}`}>
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                  </svg>
                  {!isCollapsed && <span>All Mock Test</span>}
                </div>
                {!isCollapsed && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-black ${
                      activeSection === "all-tests" ? "bg-white/20 text-white" : "bg-red-50 text-red-600"
                    }`}
                  >
                    {readyMockTests.length}
                  </span>
                )}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    All Mock Test ({readyMockTests.length})
                  </div>
                )}
              </button>

              {/* 4. Live CBT Simulator */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("live-cbt");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "justify-between px-2.5 py-2"
                } ${
                  activeSection === "live-cbt"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "Live CBT Simulator" : undefined}
              >
                <div className={`flex items-center ${isCollapsed ? "justify-center" : "gap-2.5"}`}>
                  <div className="relative">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    {isCollapsed && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    )}
                  </div>
                  {!isCollapsed && <span>Live CBT Simulator</span>}
                </div>
                {!isCollapsed && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                )}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Live CBT Simulator (National Live)
                  </div>
                )}
              </button>

              {/* 4. Performance & Analytics */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("analytics");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
                } ${
                  activeSection === "analytics"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "Performance Analytics" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                {!isCollapsed && <span>Performance &amp; AIR</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Performance &amp; AIR Analytics
                  </div>
                )}
              </button>

              {/* 5. Bilingual Solutions */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("solutions");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
                } ${
                  activeSection === "solutions"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "Bilingual Solutions" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
                {!isCollapsed && <span>Bilingual Solutions</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Bilingual Solutions (EN &amp; HI)
                  </div>
                )}
              </button>

              {/* 6. Bookmarked Tricky Questions */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("bookmarks");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "justify-between px-2.5 py-2"
                } ${
                  activeSection === "bookmarks"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "Bookmarked Questions" : undefined}
              >
                <div className={`flex items-center ${isCollapsed ? "justify-center" : "gap-2.5"}`}>
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                  </svg>
                  {!isCollapsed && <span>Tricky Bookmarks</span>}
                </div>
                {!isCollapsed && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-black ${
                      activeSection === "bookmarks" ? "bg-white/20 text-white" : "bg-red-50 text-red-600"
                    }`}
                  >
                    {bookmarkedQuestionIds.length}
                  </span>
                )}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Tricky Bookmarks ({bookmarkedQuestionIds.length})
                  </div>
                )}
              </button>

              {/* 7. Pass & Subscription */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("subscription");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
                } ${
                  activeSection === "subscription"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "Pass & Subscription" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
                </svg>
                {!isCollapsed && <span>Test Pass &amp; Plans</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Test Pass &amp; Plans
                  </div>
                )}
              </button>

              {/* 8. Aspirant Settings */}
              <button
                type="button"
                onClick={() => {
                  setActiveSection("settings");
                  setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
                } ${
                  activeSection === "settings"
                    ? "bg-red-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-red-600 hover:bg-red-50/60"
                }`}
                title={isCollapsed ? "Aspirant Settings" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {!isCollapsed && <span>Aspirant Settings</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Aspirant Settings
                  </div>
                )}
              </button>

              {/* 9. Sign Out Aspirant */}
              <button
                type="button"
                onClick={handleLogout}
                className={`w-full flex items-center rounded-md transition cursor-pointer text-left relative group ${
                  isCollapsed ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
                } text-red-600 hover:text-red-700 hover:bg-red-50/80 font-bold`}
                title={isCollapsed ? "Sign Out Aspirant" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                {!isCollapsed && <span>Sign Out Aspirant</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    Sign Out Aspirant
                  </div>
                )}
              </button>
            </nav>
          </div>

          {/* Bottom Readiness Indicator Box */}
          {!isCollapsed ? (
            <div className="p-3 rounded-lg bg-red-50/70 border border-red-200 text-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-red-700 uppercase tracking-wider">Exam Readiness</span>
                <span className="text-xs font-black text-red-600">88%</span>
              </div>
              <div className="w-full bg-red-200/60 rounded-full h-1.5 mt-1.5 overflow-hidden">
                <div className="bg-red-600 h-1.5 rounded-full" style={{ width: "88%" }}></div>
              </div>
              <p className="text-[10px] text-slate-500 mt-2 leading-tight">
                High accuracy in Reasoning &amp; English. Revise Compound Interest to reach Top 100 AIR!
              </p>
            </div>
          ) : (
            <div className="flex justify-center p-2 rounded-lg bg-red-50 border border-red-200" title="Exam Readiness: 88%">
              <span className="text-[10px] font-black text-red-600">88%</span>
            </div>
          )}
        </aside>

        {/* Mobile Sidebar Backdrop */}
        {isSidebarOpen && (
          <div
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-xs transition-opacity"
            aria-hidden="true"
          />
        )}

        {/* =========================================================================
            3. MAIN SCROLLABLE CONTENT AREA
        ========================================================================== */}
        <main className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-8 space-y-5 sm:space-y-6 pb-24 lg:pb-8">
          {/* =========================================================================
              COMPLETE PROFILE ALERT BANNER
              - Persistently displays until the student completes Educational & Address details
              - Clicking "Complete Profile Now" triggers the responsive modal popup
          ========================================================================== */}
          {!studentProfile.isProfileCompleted && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 shadow-xs transition-all">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-200/70 text-amber-900">
                        Profile Incomplete
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Complete Your Profile
                    </h3>
                    <p className="text-xs text-slate-600 max-w-xl">
                      Please submit your educational and address details to complete your student profile.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => setIsProfileModalOpen(true)}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-2 cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    <span>Complete Profile</span>
                  </button>
                </div>
              </div>
            </div>
          )}
          {/* -------------------------------------------------------------
              SECTION 1: OVERVIEW
          -------------------------------------------------------------- */}
          {activeSection === "overview" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Welcome Greeting Banner */}
              <div className="relative rounded-xl bg-gradient-to-r from-red-600 via-red-700 to-red-800 text-white p-5 sm:p-7 shadow-sm overflow-hidden">
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-bold text-white mb-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      <span>Target: {studentProfile.targetExam} 2026</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight">
                      Namaste, {studentProfile.name}!
                    </h1>
                    <p className="text-red-100 text-xs sm:text-sm mt-1 max-w-xl">
                      You are in the <strong>Top 2%</strong> of serious candidates today. Attempt today&apos;s live full-length mock to lock in your All India Rank.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const targetTest = liveMockTests[0];
                        if (targetTest) {
                          setTestToStart(targetTest);
                        } else {
                          toast.info("No mock tests available yet.");
                        }
                      }}
                      className="px-4 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-red-700 font-black text-xs shadow-md transition flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>Resume In-Progress Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection("live-cbt")}
                      className="px-3.5 py-2.5 rounded-lg bg-red-900/60 hover:bg-red-900/90 text-white font-bold text-xs border border-white/20 transition cursor-pointer"
                    >
                      <span>Live Arena</span>
                    </button>
                  </div>
                </div>

                {/* Ambient graphic accents */}
                <div className="absolute -right-10 -bottom-10 w-52 h-52 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
                <div className="absolute right-36 -top-10 w-40 h-40 bg-black/10 rounded-full blur-xl pointer-events-none"></div>
              </div>

              {/* 4 Quick Stat Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {/* 1. Tests Attempted */}
                <div className="bg-white rounded-lg p-3.5 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500">Tests Attempted</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2 sm:mt-3">
                    <div className="text-xl sm:text-2xl font-black text-slate-900">
                      {totalAttemptsCount} {totalAttemptsCount === 1 ? "Test" : "Tests"}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 mt-0.5 flex flex-wrap items-center gap-1">
                      <span>{enrolledTestKeys.length} Enrolled</span>
                      <span className="text-slate-300 hidden sm:inline">|</span>
                      <span className="text-slate-500 hidden sm:inline">
                        {totalAttemptsCount > 0 ? `Avg ${avgTimeMinutes}m` : "No attempts yet"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Overall Accuracy */}
                <div className="bg-white rounded-lg p-3.5 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500">Overall Accuracy</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2 sm:mt-3">
                    <div className="text-xl sm:text-2xl font-black text-slate-900">
                      {totalAttemptsCount > 0 ? `${avgAccuracy}%` : "--"}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 mt-0.5 flex flex-wrap items-center gap-1">
                      <span>{totalCorrectAll} Correct</span>
                      <span className="text-slate-300 hidden sm:inline">|</span>
                      <span className="text-slate-500 hidden sm:inline">{totalIncorrectAll} Wrong</span>
                    </div>
                  </div>
                </div>

                {/* 3. Best / Latest All India Rank */}
                <div className="bg-white rounded-lg p-3.5 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500">National Rank</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2 sm:mt-3">
                    <div className="text-xl sm:text-2xl font-black text-slate-900">
                      {bestRankAttempt ? `AIR #${bestRankAttempt.airRank}` : "No Rank Yet"}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-semibold text-red-600 mt-0.5 flex flex-wrap items-center gap-1">
                      <span>
                        {bestRankAttempt ? `${bestRankAttempt.percentile}%ile` : "Attempt a test"}
                      </span>
                      {bestRankAttempt && (
                        <>
                          <span className="text-slate-300 hidden sm:inline">|</span>
                          <span className="text-slate-500 hidden sm:inline">
                            {bestRankAttempt.totalCandidates} Aspirants
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4. Active Pass Status */}
                <div className="bg-white rounded-lg p-3.5 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500">Test Pass</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2 sm:mt-3">
                    <div className="text-base sm:text-lg font-black text-slate-900 truncate">
                      {studentProfile.passTier || "Free Starter"}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 mt-0.5 flex items-center gap-1 truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                      <span className="truncate">Active • {studentProfile.targetExam}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Subject-Wise Performance Breakdown */}
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Subject Accuracy &amp; Speed Diagnostic</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Aggregated analysis across your last 5 full-length competitive mocks
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection("analytics")}
                    className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                  >
                    <span>View Deep Analytics</span>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>

                {sectionAnalytics.length === 0 ? (
                  <div className="mt-4 p-5 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-center">
                    <p className="text-xs font-semibold text-slate-600">
                      Attempt any Mock Test to unlock live section-wise accuracy &amp; speed diagnostics.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                    {sectionAnalytics.slice(0, 4).map((sec, idx) => {
                      const barColors = ["bg-red-600", "bg-emerald-600", "bg-blue-600", "bg-amber-600"];
                      const textColors = ["text-red-600", "text-emerald-600", "text-blue-600", "text-amber-600"];
                      const colorIdx = idx % 4;
                      return (
                        <div key={sec.subject} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-bold text-slate-800 truncate">{sec.subject}</span>
                            <span className={`font-black shrink-0 ${textColors[colorIdx]}`}>
                              {sec.avgAccuracy}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-2 mt-2 overflow-hidden">
                            <div
                              className={`${barColors[colorIdx]} h-2 rounded-full transition-all`}
                              style={{ width: `${Math.min(100, Math.max(0, sec.avgAccuracy))}%` }}
                            ></div>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
                            <span>Avg: {sec.avgScoreLabel}</span>
                            <span
                              className={`font-semibold ${
                                sec.avgAccuracy >= 75 ? "text-emerald-700" : "text-amber-700"
                              }`}
                            >
                              {sec.avgAccuracy >= 75 ? "Strong" : "Need Revision"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Attempt History Table */}
              <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Recent Mock Test Attempts &amp; Scorecards</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Review detailed question-by-question solutions, AIR rankings, and answer keys
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection("my-tests")}
                    className="px-3 py-1.5 rounded-md bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <span>Explore More Mock Tests</span>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </button>
                </div>

                {attemptHistory.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <div className="font-bold text-slate-700 text-sm">No Exam Attempts Recorded Yet</div>
                    <p className="text-xs text-slate-400">
                      Enroll and start any mock test to see your live Scorecard, Accuracy, and AIR here.
                    </p>
                  </div>
                ) : (
                <>
                {/* Mobile Touch Cards View (sm:hidden) */}
                <div className="sm:hidden divide-y divide-slate-100">
                  {attemptHistory.map((att) => (
                    <div key={att.id} className="p-3.5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-900 text-xs leading-snug">{att.testTitle}</h4>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              {att.category}
                            </span>
                            <span className="text-[10px] text-slate-400">{att.date}</span>
                          </div>
                        </div>
                        <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {att.accuracy}% Acc
                        </span>
                      </div>

                      {/* Key Metric Highlights */}
                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-center">
                        <div>
                          <span className="text-[9px] text-slate-400 uppercase font-semibold block">Score</span>
                          <span className="text-xs font-black text-slate-900">{att.score}</span>
                          <span className="text-[10px] text-slate-400">/{att.totalMarks}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 uppercase font-semibold block">All India</span>
                          <span className="text-xs font-black text-red-600">AIR #{att.airRank}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 uppercase font-semibold block">Percentile</span>
                          <span className="text-xs font-black text-blue-600">{att.percentile}%</span>
                        </div>
                      </div>

                      {/* Touch Action Buttons */}
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setSelectedScorecard(att)}
                          className="flex-1 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs text-center transition cursor-pointer shadow-2xs"
                        >
                          View Scorecard
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenSolutions(att.id)}
                          className="flex-1 py-1.5 rounded-md border border-slate-200 hover:border-red-200 hover:text-red-600 text-slate-700 font-bold text-xs text-center transition cursor-pointer bg-white"
                        >
                          Solutions
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop & Tablet Table View (hidden sm:block) */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Test Title</th>
                        <th className="py-3 px-3">Date</th>
                        <th className="py-3 px-3">Score</th>
                        <th className="py-3 px-3">Accuracy</th>
                        <th className="py-3 px-3">AIR Rank</th>
                        <th className="py-3 px-3">Percentile</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {attemptHistory.map((att) => (
                        <tr key={att.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3.5 px-4 font-bold text-slate-900">
                            <div>{att.testTitle}</div>
                            <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              {att.category}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-slate-500">{att.date}</td>
                          <td className="py-3.5 px-3">
                            <span className="font-bold text-slate-900">{att.score}</span>
                            <span className="text-[11px] text-slate-400"> / {att.totalMarks}</span>
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {att.accuracy}%
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="font-extrabold text-red-600">AIR #{att.airRank}</span>
                            <span className="text-[10px] text-slate-400 block font-normal">/{att.totalCandidates}</span>
                          </td>
                          <td className="py-3.5 px-3 font-bold text-slate-800">{att.percentile}%</td>
                          <td className="py-3.5 px-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => setSelectedScorecard(att)}
                              className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition cursor-pointer"
                            >
                              Scorecard
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSolutions(att.id)}
                              className="px-2 py-1 rounded border border-slate-200 hover:border-red-200 hover:text-red-600 text-slate-600 font-bold text-xs transition cursor-pointer"
                            >
                              Solution
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
                )}
              </div>

              {/* Upcoming National Live CBT Event Callout */}
              <div className="bg-white rounded-lg p-5 border border-red-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black bg-red-100 text-red-700 uppercase">
                        National Live Test
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        {liveMockEvent.startTime}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-1">
                      {liveMockEvent.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      48,920+ candidates registered across 28 States &amp; UTs. Compare your live All India Rank on TCS-style screen.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      showToast("Registered successfully for National Live CBT! Reminder set.");
                    }}
                    className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                  >
                    Register Free
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection("live-cbt")}
                    className="px-3 py-2 rounded-md border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-700 font-bold text-xs transition cursor-pointer"
                  >
                    Live Arena
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 2: MY MOCK TESTS
          -------------------------------------------------------------- */}
          {/* -------------------------------------------------------------
              SECTION 2B: ALL TEST DIRECTORY
          -------------------------------------------------------------- */}
          {activeSection === "all-tests" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Header & Filters */}
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl font-black text-slate-900">All Mock Test</h1>
                      <span className="px-2 py-0.5 rounded bg-red-50 text-red-600 border border-red-200 text-[11px] font-black">
                        {allTestsFiltered.length} Tests
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Browse all available mock tests across every exam category and launch any test anytime.
                    </p>
                  </div>

                  {/* Search Input */}
                  <div className="relative w-full md:w-72">
                    <input
                      type="text"
                      value={allTestsSearch}
                      onChange={(e) => setAllTestsSearch(e.target.value)}
                      placeholder="Search test name, category, exam..."
                      className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition font-medium"
                    />
                    <svg
                      className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>

                {/* Category Filter Pills + Tier Filter */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
                  {["ALL", ...dbCategories.map((c) => c.id)].map((cat) => (
                    <button
                      key={`all-test-cat-${cat}`}
                      type="button"
                      onClick={() => setAllTestsCategory(cat)}
                      className={`px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                        allTestsCategory === cat
                          ? "bg-red-600 text-white shadow-2xs"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      }`}
                    >
                      {cat === "ALL" ? "All Categories" : cat}
                    </button>
                  ))}

                  <div className="ml-auto hidden sm:flex items-center gap-1 border-l border-slate-200 pl-3">
                    <button
                      type="button"
                      onClick={() => setAllTestsTier("all")}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        allTestsTier === "all" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllTestsTier("free")}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        allTestsTier === "free" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      Free
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllTestsTier("pro")}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        allTestsTier === "pro" ? "bg-purple-600 text-white" : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      Pro Pass
                    </button>
                  </div>
                </div>
              </div>

              {/* All Test Cards Grid */}
              {allTestsFiltered.length === 0 ? (
                <div className="bg-white rounded-lg p-10 border border-dashed border-slate-300 text-center space-y-1.5">
                  <div className="font-bold text-slate-700 text-sm">
                    {readyMockTests.length === 0
                      ? "No Mock Tests Ready Yet"
                      : "No Tests Match Your Filter"}
                  </div>
                  <p className="text-xs text-slate-400">
                    {readyMockTests.length === 0
                      ? "Mock tests appear here once their questions are added."
                      : 'Try clearing the search query or selecting "All Categories".'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {allTestsFiltered.map((test) => (
                    <div
                      key={`all-${test.dbId ?? test.id}`}
                      className="bg-white rounded-lg border border-slate-200 hover:border-red-300 shadow-2xs hover:shadow-xs transition p-4 sm:p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-red-50 text-red-600 border border-red-200 truncate">
                            {test.category} &bull; {test.examName}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                test.isFree
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-purple-50 text-purple-700 border-purple-200"
                              }`}
                            >
                              {test.isFree ? "Free" : "Pass Pro"}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-600">
                              ★ {Number(test.rating || 5)}
                            </span>
                          </div>
                        </div>

                        <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                          {test.title}
                        </h3>

                        <div className="grid grid-cols-3 gap-2 mt-3.5 py-2.5 px-3 rounded-md bg-slate-50 border border-slate-100 text-center text-xs">
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold uppercase">Questions</div>
                            <div className="font-black text-slate-800">{test.savedQuestionsCount ?? test.questions} Qs</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold uppercase">Duration</div>
                            <div className="font-black text-slate-800">{test.durationMinutes} Mins</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold uppercase">Total Marks</div>
                            <div className="font-black text-slate-800">{test.totalMarks} Marks</div>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="flex items-center gap-1">
                            <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
                            </svg>
                            <span>{test.languages.join(" / ")}</span>
                          </span>
                          <div className="flex items-center gap-2 font-medium">
                            <span className="text-red-600 font-semibold">
                              {(test.enrolledCount ?? 0).toLocaleString()} Aspirants
                            </span>
                            <span className="text-slate-300">&bull;</span>
                            <span>{test.participants.toLocaleString()} Attempts</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100">
                        {(() => {
                          const testKey = String(test.dbId ?? test.id);
                          const isEnrolled = enrolledTestKeys.includes(testKey);
                          const isEnrolling = enrollingTestKey === testKey;
                          return isEnrolled ? (
                            <button
                              type="button"
                              onClick={() => setActiveSection("my-tests")}
                              className="w-full py-2 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Enrolled &bull; Go to My Mock Tests</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isEnrolling}
                              onClick={() => void handleEnrollTest(test)}
                              className="w-full py-2 rounded-md bg-red-600 hover:bg-red-700 active:scale-98 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                              </svg>
                              <span>{isEnrolling ? "Enrolling..." : "Enroll Test"}</span>
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === "my-tests" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Header with Search and Category Filter */}
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">Mock Test Series Catalog</h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Practice authentic TCS and NTA pattern mock tests with bilingual support
                    </p>
                  </div>
                  {/* Search Bar */}
                  <div className="relative w-full md:w-72">
                    <input
                      type="text"
                      value={testSearch}
                      onChange={(e) => setTestSearch(e.target.value)}
                      placeholder="Search mock tests by name or exam..."
                      className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition font-medium"
                    />
                    <svg
                      className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>

                {/* Category Filter Badges (Live from MySQL Database) */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
                  {["ALL", ...dbCategories.map((c) => c.id)].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTestCategory(cat)}
                      className={`px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                        testCategory === cat
                          ? "bg-red-600 text-white shadow-2xs"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      }`}
                    >
                      {cat === "ALL" ? "All Exams" : cat}
                    </button>
                  ))}
                  <div className="ml-auto hidden sm:flex items-center gap-1 border-l border-slate-200 pl-3">
                    <button
                      type="button"
                      onClick={() => setTestStatusFilter("all")}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        testStatusFilter === "all" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestStatusFilter("free")}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        testStatusFilter === "free" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      Free Mocks
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestStatusFilter("attempted")}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        testStatusFilter === "attempted" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      Attempted ({attemptHistory.length})
                    </button>
                  </div>
                </div>

                {/* Mobile Sub-Filter Quick Pills */}
                <div className="flex sm:hidden items-center gap-1.5 pt-1 text-xs font-bold overflow-x-auto scrollbar-none">
                  <button
                    type="button"
                    onClick={() => setTestStatusFilter("all")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      testStatusFilter === "all" ? "bg-slate-900 text-white shadow-2xs" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    All Mocks
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestStatusFilter("free")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      testStatusFilter === "free" ? "bg-emerald-600 text-white shadow-2xs" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    Free Mocks
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestStatusFilter("attempted")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      testStatusFilter === "attempted" ? "bg-red-600 text-white shadow-2xs" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    Attempted ({attemptHistory.length})
                  </button>
                </div>
              </div>

              {/* Mock Test Cards Grid */}
              {filteredTests.length === 0 ? (
                <div className="bg-white rounded-lg p-10 border border-dashed border-slate-300 text-center space-y-3">
                  <div className="font-bold text-slate-800 text-sm">
                    {enrolledMyTests.length === 0
                      ? "You Haven't Enrolled in Any Mock Test Yet"
                      : "No Enrolled Mock Tests Match Your Filter"}
                  </div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    {enrolledMyTests.length === 0
                      ? "Go to All Mock Test in the sidebar to browse available tests and enroll."
                      : "Try clearing your search or category filters."}
                  </p>
                  {enrolledMyTests.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveSection("all-tests")}
                      className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                    >
                      Browse All Mock Test
                    </button>
                  )}
                </div>
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTests.map((test) => {
                  const hasAttempted = attemptHistory.some((att) => att.testId === test.id);
                  const attRecord = attemptHistory.find((att) => att.testId === test.id);

                  return (
                    <div
                      key={test.id}
                      className="bg-white rounded-lg border border-slate-200 hover:border-red-300 shadow-2xs hover:shadow-xs transition p-4 sm:p-5 flex flex-col justify-between"
                    >
                      <div>
                        {/* Tags */}
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-red-50 text-red-600 border border-red-200">
                            {test.examName}
                          </span>
                          <div className="flex items-center gap-1">
                            {test.isFree ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Free Test
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                Pass Pro
                              </span>
                            )}
                            <span className="text-[10px] font-semibold text-slate-500">
                              ★ {test.rating}
                            </span>
                          </div>
                        </div>

                        {/* Title */}
                        <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                          {test.title}
                        </h3>

                        {/* Specs */}
                        <div className="grid grid-cols-3 gap-2 mt-3.5 py-2.5 px-3 rounded-md bg-slate-50 border border-slate-100 text-center text-xs">
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold uppercase">Questions</div>
                            <div className="font-black text-slate-800">{test.questions} Qs</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold uppercase">Duration</div>
                            <div className="font-black text-slate-800">{test.durationMinutes} Mins</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400 font-semibold uppercase">Total Marks</div>
                            <div className="font-black text-slate-800">{test.totalMarks} Marks</div>
                          </div>
                        </div>

                        {/* Languages, Enrolled Aspirants & Real-Time Attempts */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="flex items-center gap-1">
                            <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129" />
                            </svg>
                            <span>{test.languages.join(" / ")}</span>
                          </span>
                          <div className="flex items-center gap-2 font-medium">
                            <span className="text-red-600 font-semibold">
                              {(test.enrolledCount ?? 0).toLocaleString()} Aspirants
                            </span>
                            <span className="text-slate-300">&bull;</span>
                            <span>{test.participants.toLocaleString()} Attempts</span>
                          </div>
                        </div>

                        {/* If Attempted badge */}
                        {hasAttempted && attRecord && (
                          <div className="mt-2.5 p-2 rounded bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
                            <span>Your Score: <strong>{attRecord.score}/{attRecord.totalMarks}</strong></span>
                            <span className="font-bold">AIR #{attRecord.airRank}</span>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                        {hasAttempted && attRecord ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setSelectedScorecard(attRecord)}
                              className="flex-1 py-2 rounded-md bg-white border border-slate-200 hover:border-red-200 hover:text-red-600 text-slate-700 font-bold text-xs transition cursor-pointer text-center"
                            >
                              View Scorecard
                            </button>
                            <button
                              type="button"
                              onClick={() => setTestToStart(test)}
                              className="flex-1 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition cursor-pointer text-center"
                            >
                              Retake Test
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setTestToStart(test)}
                            className="w-full py-2 rounded-md bg-red-600 hover:bg-red-700 active:scale-98 text-white font-bold text-xs shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                            </svg>
                            <span>Start Mock Test</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 3: LIVE CBT SIMULATOR ARENA
          -------------------------------------------------------------- */}
          {activeSection === "live-cbt" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* CBT Arena Live Banner */}
              <div className="bg-white rounded-lg p-5 sm:p-6 border border-red-200 shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping"></span>
                      <span className="text-xs font-black uppercase text-red-600 tracking-wider">
                        Real-Time TCS iON Engine Simulation
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                      All India Live CBT Examination Arena
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                      Experience identical exam screen layout, scientific virtual timer, color-coded question palette (Answered, Marked for Review, Not Visited), negative marking, and instant All India Percentile.
                    </p>
                  </div>

                  <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const firstTest = readyMockTests[0] || liveMockTests[0];
                        if (firstTest) {
                          setTestToStart(firstTest);
                        } else {
                          toast.info("No mock tests available yet.");
                        }
                      }}
                      className="px-5 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black text-sm shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      </svg>
                      <span>Enter Live Test Arena</span>
                    </button>
                    <Link
                      href="/#live-cbt"
                      className="px-4 py-3 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-700 font-bold text-xs transition text-center"
                    >
                      Launch CBT Simulator Demo
                    </Link>
                  </div>
                </div>

                {/* Live Exam Parameters Box */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100 text-xs">
                  <div className="p-3 rounded-md bg-slate-50 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-semibold uppercase">Currently Attempting</span>
                    <div className="text-base font-black text-slate-900 mt-0.5">14,820 Candidates</div>
                  </div>
                  <div className="p-3 rounded-md bg-slate-50 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-semibold uppercase">CBT Server Latency</span>
                    <div className="text-base font-black text-emerald-600 mt-0.5">12ms (Zero Lag)</div>
                  </div>
                  <div className="p-3 rounded-md bg-slate-50 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-semibold uppercase">Anti-Cheating Sandbox</span>
                    <div className="text-base font-black text-slate-900 mt-0.5">Active (Tab Lock)</div>
                  </div>
                  <div className="p-3 rounded-md bg-slate-50 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-semibold uppercase">Marking Scheme</span>
                    <div className="text-base font-black text-slate-900 mt-0.5">+2.0 / -0.50 Neg</div>
                  </div>
                </div>
              </div>

              {/* National Live Leaderboard Preview */}
              <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">National Mega Mock 01: Top 5 Rankers</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live standings updated in real time from across 28 states
                    </p>
                  </div>
                  <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded">
                    Your Rank: #4 (Top 0.05%)
                  </span>
                </div>

                {/* Mobile Leaderboard Cards View (sm:hidden) */}
                <div className="sm:hidden divide-y divide-slate-100">
                  {liveLeaderboard.map((user) => (
                    <div
                      key={user.rank}
                      className={`p-3.5 flex items-center justify-between gap-3 ${
                        user.isYou ? "bg-red-50/70 border-l-4 border-red-600" : ""
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 font-black text-xs text-slate-800 flex items-center justify-center shrink-0 border border-slate-200">
                          {user.rank === 1 && "🥇"}
                          {user.rank === 2 && "🥈"}
                          {user.rank === 3 && "🥉"}
                          {user.rank > 3 && `#${user.rank}`}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-xs truncate flex items-center gap-1.5">
                            <span>{user.name}</span>
                            {user.isYou && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-red-600 text-white font-black">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {user.state} • {user.time}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-black text-slate-900 text-xs">{user.score} pts</div>
                        <span className="inline-block text-[10px] font-bold text-emerald-600">
                          {user.accuracy} Acc
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop & Tablet Leaderboard Table View (hidden sm:block) */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Rank</th>
                        <th className="py-3 px-4">Candidate Name</th>
                        <th className="py-3 px-3">State</th>
                        <th className="py-3 px-3">Score</th>
                        <th className="py-3 px-3">Accuracy</th>
                        <th className="py-3 px-4">Time Taken</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {liveLeaderboard.map((user) => (
                        <tr
                          key={user.rank}
                          className={`${
                            user.isYou ? "bg-red-50/80 font-bold text-red-900" : "hover:bg-slate-50"
                          } transition`}
                        >
                          <td className="py-3.5 px-4 font-black">
                            {user.rank === 1 && "🥇 Rank 1"}
                            {user.rank === 2 && "🥈 Rank 2"}
                            {user.rank === 3 && "🥉 Rank 3"}
                            {user.rank > 3 && `#${user.rank}`}
                          </td>
                          <td className="py-3.5 px-4 font-bold">
                            {user.name}
                            {user.isYou && (
                              <span className="ml-2 text-[10px] px-1.5 py-0.2 rounded bg-red-600 text-white">
                                You
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-slate-500">{user.state}</td>
                          <td className="py-3.5 px-3 font-bold text-slate-900">{user.score}</td>
                          <td className="py-3.5 px-3 text-emerald-600 font-bold">{user.accuracy}</td>
                          <td className="py-3.5 px-4 text-slate-600">{user.time}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 4: PERFORMANCE & ANALYTICS
          -------------------------------------------------------------- */}
          {activeSection === "analytics" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs">
                <h1 className="text-xl font-black text-slate-900">Comprehensive Performance Diagnostics</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Live accuracy, time management, and section mastery computed from your submitted MySQL test attempts
                </p>

                {totalAttemptsCount === 0 ? (
                  <div className="mt-5 p-8 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-center space-y-3">
                    <h3 className="text-sm font-bold text-slate-800">No Test Analytics Available Yet</h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Submit at least one Mock Test in the Live CBT interface to view your real accuracy, time-per-question, and section-wise strength diagnostics.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSection("all-tests")}
                      className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Explore Mock Tests
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Score Progression Comparison */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                        <span className="text-xs font-bold text-slate-500">Average Score</span>
                        <div className="text-2xl font-black text-slate-900 mt-1">
                          {avgScoreNumeric} / {avgTotalMarks}
                        </div>
                        <div className="text-xs font-semibold text-emerald-600 mt-1">
                          Across {totalAttemptsCount} submitted {totalAttemptsCount === 1 ? "attempt" : "attempts"}
                        </div>
                      </div>
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                        <span className="text-xs font-bold text-slate-500">Average Speed</span>
                        <div className="text-2xl font-black text-slate-900 mt-1">
                          {totalAnsweredAll > 0
                            ? `${Math.round(
                                attemptHistory.reduce((sum, a) => sum + a.timeSpentMinutes * 60, 0) /
                                  totalAnsweredAll
                              )} sec / question`
                            : `${avgTimeMinutes} min / test`}
                        </div>
                        <div className="text-xs font-semibold text-slate-600 mt-1">
                          Avg Time Spent: {avgTimeMinutes} mins per mock
                        </div>
                      </div>
                      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                        <span className="text-xs font-bold text-slate-500">Overall Accuracy</span>
                        <div className="text-2xl font-black text-slate-900 mt-1">{avgAccuracy}%</div>
                        <div className="text-xs font-semibold text-slate-600 mt-1">
                          {totalCorrectAll} Correct &bull; {totalIncorrectAll} Incorrect
                        </div>
                      </div>
                    </div>

                    {/* Strength & Weakness Matrix */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6 pt-5 border-t border-slate-100">
                      {/* Strong Sections */}
                      <div className="p-4 rounded-lg bg-emerald-50/50 border border-emerald-200">
                        <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm mb-3">
                          <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                          </svg>
                          <span>Strong Sections (&ge; 75% Accuracy)</span>
                        </div>
                        {strongSections.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No section has crossed 75% accuracy yet. Keep practicing!
                          </p>
                        ) : (
                          <div className="space-y-2 text-xs">
                            {strongSections.map((sec) => (
                              <div
                                key={sec.subject}
                                className="flex items-center justify-between p-2 rounded bg-white border border-emerald-100"
                              >
                                <span className="font-semibold text-slate-800">{sec.subject}</span>
                                <span className="font-bold text-emerald-700">
                                  {sec.avgAccuracy}% Accuracy ({sec.avgScoreLabel})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Focus Areas */}
                      <div className="p-4 rounded-lg bg-amber-50/50 border border-amber-200">
                        <div className="flex items-center gap-2 text-amber-800 font-bold text-sm mb-3">
                          <svg className="w-4 h-4 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                          <span>Focus Improvement Areas (&lt; 75% Accuracy)</span>
                        </div>
                        {weakSections.length === 0 ? (
                          <p className="text-xs text-emerald-700 font-semibold">
                            Great control! All attempted sections are above 75% accuracy.
                          </p>
                        ) : (
                          <div className="space-y-2 text-xs">
                            {weakSections.map((sec) => (
                              <div
                                key={sec.subject}
                                className="flex items-center justify-between p-2 rounded bg-white border border-amber-100"
                              >
                                <span className="font-semibold text-slate-800">{sec.subject}</span>
                                <span className="font-bold text-amber-700">
                                  {sec.avgAccuracy}% Accuracy ({sec.avgScoreLabel})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 5: BILINGUAL SOLUTIONS
          -------------------------------------------------------------- */}
          {activeSection === "solutions" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">Test Attempt Solutions &amp; Answer Key</h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Inspect every question from your submitted tests, compare your marked choice vs correct answer, and bookmark tricky questions
                    </p>
                  </div>
                  {attemptHistory.length > 0 && (
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={selectedSolutionAttemptId}
                        onChange={(e) => void loadAttemptSolutions(e.target.value)}
                        className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-bold text-slate-800 outline-none focus:border-red-600 cursor-pointer max-w-[260px]"
                      >
                        {attemptHistory.map((att) => (
                          <option key={att.id} value={att.id}>
                            {att.testTitle} ({att.score}/{att.totalMarks} &bull; {att.date})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {solutionSubjectsList.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs font-bold overflow-x-auto pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedSolutionSubject("ALL")}
                      className={`px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                        selectedSolutionSubject === "ALL"
                          ? "bg-red-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      All Sections ({solutionReviewQuestions.length})
                    </button>
                    {solutionSubjectsList.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setSelectedSolutionSubject(sub)}
                        className={`px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                          selectedSolutionSubject === sub
                            ? "bg-red-600 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {attemptHistory.length === 0 ? (
                <div className="bg-white rounded-lg p-10 text-center border border-slate-200 space-y-3">
                  <h3 className="text-base font-bold text-slate-800">No Attempted Tests Yet</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Attempt and submit any Mock Test first — its full question-by-question solutions and answer key will appear automatically right here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveSection("all-tests")}
                    className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Start a Mock Test
                  </button>
                </div>
              ) : solutionLoading ? (
                <div className="bg-white rounded-lg p-10 text-center border border-slate-200 text-xs font-semibold text-slate-500">
                  Loading test solutions from database...
                </div>
              ) : solutionReviewQuestions.length === 0 ? (
                <div className="bg-white rounded-lg p-10 text-center border border-slate-200 space-y-2">
                  <h3 className="text-sm font-bold text-slate-800">
                    Question breakdown not available for this attempt
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select another submitted attempt from the dropdown above or attempt a test with question bank questions.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {solutionAttemptMeta && (
                    <div className="px-4 py-3 rounded-lg bg-slate-900 text-white text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">{solutionAttemptMeta.testTitle}</span>
                      <span className="text-slate-300 font-semibold">
                        Score: <strong className="text-white">{solutionAttemptMeta.score}/{solutionAttemptMeta.totalMarks}</strong> &bull; Accuracy: <strong className="text-emerald-400">{solutionAttemptMeta.accuracy}%</strong>
                      </span>
                    </div>
                  )}

                  {solutionReviewQuestions
                    .filter(
                      (q) =>
                        selectedSolutionSubject === "ALL" ||
                        q.sectionName === selectedSolutionSubject
                    )
                    .map((q, idx) => {
                      const isBookmarked = bookmarkedQuestionIds.includes(q.id);
                      const isSkipped = q.selectedOption === null || q.selectedOption === undefined;
                      const isCorrect = !isSkipped && q.selectedOption === q.correctOption;

                      return (
                        <div
                          key={q.id}
                          className="bg-white rounded-lg border border-slate-200 p-5 shadow-2xs space-y-4"
                        >
                          {/* Question Header */}
                          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-6 h-6 rounded bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="font-bold text-slate-800 truncate">{q.sectionName}</span>
                              <span className="text-slate-400">&bull;</span>
                              <span className="text-slate-500 text-[11px] shrink-0">
                                +{q.marks} / -{q.negativeMarks}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                  isSkipped
                                    ? "bg-slate-100 text-slate-600 border-slate-200"
                                    : isCorrect
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                                }`}
                              >
                                {isSkipped ? "Unattempted" : isCorrect ? "Correct" : "Incorrect"}
                              </span>
                              <button
                                type="button"
                                onClick={() => void toggleBookmark(q.id)}
                                className={`p-1.5 rounded-md transition cursor-pointer ${
                                  isBookmarked
                                    ? "bg-red-600 text-white shadow-xs"
                                    : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                                }`}
                                title={isBookmarked ? "Remove Bookmark" : "Save Question to Bookmarks"}
                              >
                                <svg
                                  className="w-4 h-4"
                                  fill={isBookmarked ? "currentColor" : "none"}
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>

                          {/* Question Text */}
                          <div className="text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                            {q.questionText}
                          </div>

                          {/* Options */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            {q.options.map((opt, optIdx) => {
                              const optCorrect = optIdx === q.correctOption;
                              const optUserPick = q.selectedOption !== null && optIdx === q.selectedOption;

                              return (
                                <div
                                  key={optIdx}
                                  className={`p-3 rounded-md border flex items-center justify-between gap-2 ${
                                    optCorrect
                                      ? "bg-emerald-50/80 border-emerald-300 text-emerald-900 font-bold"
                                      : optUserPick && !optCorrect
                                      ? "bg-red-50/80 border-red-300 text-red-900 font-bold"
                                      : "bg-slate-50 border-slate-200 text-slate-700"
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center font-bold text-[10px] shrink-0">
                                      {String.fromCharCode(65 + optIdx)}
                                    </span>
                                    <span className="break-words">{opt}</span>
                                  </div>
                                  {optCorrect && (
                                    <span className="text-[10px] font-black uppercase text-emerald-700 px-1.5 py-0.5 rounded bg-emerald-100 shrink-0">
                                      Correct
                                    </span>
                                  )}
                                  {optUserPick && !optCorrect && (
                                    <span className="text-[10px] font-black uppercase text-red-700 px-1.5 py-0.5 rounded bg-red-100 shrink-0">
                                      Your Choice
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 6: BOOKMARKED QUESTIONS
          -------------------------------------------------------------- */}
          {activeSection === "bookmarks" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-black text-slate-900">Bookmarked Tricky Questions</h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Your saved questions synced across Live Exam Review &amp; Solutions for quick pre-exam revision
                    </p>
                  </div>
                  <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-3 py-1.5 rounded-md self-start sm:self-auto">
                    {savedBookmarks.length} Saved {savedBookmarks.length === 1 ? "Question" : "Questions"}
                  </span>
                </div>
              </div>

              {savedBookmarks.length === 0 ? (
                <div className="bg-white rounded-lg p-10 text-center border border-slate-200">
                  <svg className="w-12 h-12 text-slate-300 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                  </svg>
                  <h3 className="text-base font-bold text-slate-800 mt-3">No Saved Questions Yet</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    While reviewing solutions or after submitting a Live Mock Test, click the bookmark icon on any question to save it here.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleOpenSolutions()}
                    className="mt-4 px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Browse Solutions
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {savedBookmarks.map((bm, idx) => (
                    <div key={bm.bookmarkId} className="bg-white rounded-lg border border-slate-200 p-5 shadow-2xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-2 border-b border-slate-100">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">
                            #{idx + 1} &bull; {bm.sectionName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                            {bm.categoryCode}
                          </span>
                          <span className="text-[11px] text-slate-500 truncate max-w-[220px]">
                            {bm.mockTestTitle}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void toggleBookmark(bm.questionId)}
                          className="text-red-600 hover:text-red-700 text-xs font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="text-sm font-medium text-slate-800 whitespace-pre-line">
                        {bm.questionText}
                      </div>
                      <div className="p-3 rounded bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 font-semibold">
                        Correct Option: {String.fromCharCode(65 + bm.correctOption)} (
                        {bm.options[bm.correctOption] || ""})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 7: PASS & SUBSCRIPTION
          -------------------------------------------------------------- */}
          {activeSection === "subscription" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              {/* Active Plan Overview */}
              <div className="bg-white rounded-lg p-5 sm:p-6 border border-red-200 shadow-2xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      Active Subscription
                    </span>
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5">
                      1-Year Ultimate CBT Pass
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">
                      Unlimited access to all 500+ SSC, Railway, Banking, and State PSC test series with live ranks.
                    </p>
                  </div>
                  <div className="text-left md:text-right">
                    <div className="text-2xl font-black text-red-600">₹999 / year</div>
                    <div className="text-xs font-semibold text-emerald-600 mt-0.5">Valid until December 31, 2026</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 pt-4 border-t border-slate-100 text-xs">
                  <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-800">500+ Mocks Included</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Tier 1 &amp; Tier 2 Full Length</div>
                  </div>
                  <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-800">National Live Arena</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Real-time All India Rank (AIR)</div>
                  </div>
                  <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-800">Bilingual Solutions</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">English &amp; Hindi Short-Tricks</div>
                  </div>
                </div>
              </div>

              {/* Other Plans Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Plan 1 */}
                <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">3-Month Sprint Pass</h3>
                    <p className="text-xs text-slate-500 mt-1">Ideal for fast revision before upcoming prelims</p>
                    <div className="text-2xl font-black text-slate-900 mt-3">₹349</div>
                    <ul className="mt-4 space-y-2 text-xs text-slate-600">
                      <li className="flex items-center gap-2">✓ 50+ Mock Tests</li>
                      <li className="flex items-center gap-2">✓ Bilingual Solutions</li>
                      <li className="flex items-center gap-2">✓ Standard Percentile</li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => showToast("Plan selected. Processing mock payment gateway...")}
                    className="w-full mt-6 py-2 rounded-md border border-slate-300 hover:border-red-600 hover:text-red-600 font-bold text-xs transition cursor-pointer"
                  >
                    Select 3-Month Plan
                  </button>
                </div>

                {/* Plan 2: Best Value */}
                <div className="bg-white rounded-lg p-5 border-2 border-red-600 shadow-md relative flex flex-col justify-between">
                  <span className="absolute -top-3 right-4 px-2 py-0.5 rounded bg-red-600 text-white font-black text-[10px] uppercase tracking-wide">
                    Most Popular
                  </span>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">6-Month Comprehensive Pass</h3>
                    <p className="text-xs text-slate-500 mt-1">Full coverage of Tier-1 and Tier-2 exams</p>
                    <div className="text-2xl font-black text-slate-900 mt-3">₹599</div>
                    <ul className="mt-4 space-y-2 text-xs text-slate-600">
                      <li className="flex items-center gap-2">✓ 200+ Mock Tests</li>
                      <li className="flex items-center gap-2">✓ Live All India National Ranking</li>
                      <li className="flex items-center gap-2">✓ Bilingual Step-by-Step Explanations</li>
                      <li className="flex items-center gap-2">✓ Tricky Question Bookmark Vault</li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => showToast("Plan selected. Processing mock payment gateway...")}
                    className="w-full mt-6 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition cursor-pointer"
                  >
                    Upgrade to 6-Month
                  </button>
                </div>

                {/* Plan 3 */}
                <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">1-Year Ultimate Pass</h3>
                    <p className="text-xs text-slate-500 mt-1">Complete 365-day access to all central &amp; state exams</p>
                    <div className="text-2xl font-black text-slate-900 mt-3">₹999</div>
                    <ul className="mt-4 space-y-2 text-xs text-slate-600">
                      <li className="flex items-center gap-2 font-bold text-emerald-700">✓ Currently Active on your Account</li>
                      <li className="flex items-center gap-2">✓ 500+ All India Tests</li>
                      <li className="flex items-center gap-2">✓ TCS iON Exact CBT Engine</li>
                      <li className="flex items-center gap-2">✓ AI-driven Speed &amp; Accuracy Diagnostics</li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    disabled
                    className="w-full mt-6 py-2 rounded-md bg-slate-100 text-slate-400 font-bold text-xs cursor-not-allowed"
                  >
                    Active Plan
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 8: ASPIRANT SETTINGS
          -------------------------------------------------------------- */}
          {activeSection === "settings" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs">
                <h1 className="text-xl font-black text-slate-900">Aspirant Profile &amp; Preferences</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update your exam focus, language choice, and performance alerts
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    showToast("Profile settings saved successfully!");
                  }}
                  className="space-y-4 mt-6 max-w-xl"
                >
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">Candidate Full Name</label>
                    <input
                      type="text"
                      value={studentProfile.name}
                      onChange={(e) => setStudentProfile({ ...studentProfile, name: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 rounded-md px-3.5 py-2 text-xs font-medium text-slate-900 outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">Registered Email Address</label>
                    <input
                      type="email"
                      value={studentProfile.email}
                      disabled
                      className="w-full bg-slate-100 border border-slate-300 rounded-md px-3.5 py-2 text-xs font-medium text-slate-500 outline-none cursor-not-allowed"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">Target Competitive Exam</label>
                    <select
                      value={studentProfile.targetExam}
                      onChange={(e) => setStudentProfile({ ...studentProfile, targetExam: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 rounded-md px-3 py-2 text-xs font-medium text-slate-900 outline-none cursor-pointer"
                    >
                      {dbCategories.length === 0 ? (
                        <option value={studentProfile.targetExam}>{studentProfile.targetExam}</option>
                      ) : (
                        <>
                          {!dbCategories.some((c) => c.name === studentProfile.targetExam) && (
                            <option value={studentProfile.targetExam}>{studentProfile.targetExam}</option>
                          )}
                          {dbCategories.map((cat) => (
                            <option key={cat.id} value={cat.name}>
                              {cat.name}{cat.targetExams ? ` (${cat.targetExams})` : ""}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">Default Exam Interface Language</label>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <label className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                        <input type="radio" name="lang" defaultChecked className="accent-red-600" />
                        <span className="font-bold text-slate-800">English (Primary)</span>
                      </label>
                      <label className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                        <input type="radio" name="lang" className="accent-red-600" />
                        <span className="font-bold text-slate-800">हिन्दी (Hindi)</span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                    >
                      Save Preferences
                    </button>
                  </div>
                </form>

                {/* Educational & Address Details Summary Card */}
                <div className="mt-6 pt-5 border-t border-slate-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">Educational &amp; Residential Address</h3>
                        {studentProfile.isProfileCompleted ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                            Verified ✓
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-50 text-amber-700 border border-amber-200 uppercase">
                            Incomplete ⚠️
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {studentProfile.isProfileCompleted
                          ? `${studentProfile.highestQualification || "Graduation"} • ${studentProfile.city || "Delhi"}, ${studentProfile.state || "Delhi"}`
                          : "Educational qualifications and residential address details are missing."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsProfileModalOpen(true)}
                      className="px-3.5 py-2 rounded-md bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition cursor-pointer self-start sm:self-auto flex items-center gap-1.5"
                    >
                      <span>{studentProfile.isProfileCompleted ? "Edit Qualifications & Address" : "Complete Profile Now"}</span>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              {/* Security & Active Session Card */}
              <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-2xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-sm font-black text-slate-900">Active Session &amp; Security</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Manage your logged-in device session and credentials.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>Session Active</span>
                  </span>
                </div>

                <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-slate-900">{studentProfile.name}</div>
                    <div className="text-[11px] text-slate-500">{studentProfile.email}</div>
                    <div className="text-[10px] text-red-600 font-bold uppercase tracking-wider mt-1">
                      {studentProfile.passTier} • {studentProfile.targetExam}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition cursor-pointer shadow-xs shrink-0"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span>Log Out from this Device</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* =========================================================================
          4. MODAL: SCORECARD PREVIEW (Responsive Mobile Bottom-Sheet & Desktop Dialog)
      ========================================================================== */}
      {selectedScorecard && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white rounded-t-2xl sm:rounded-xl border-t sm:border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] sm:max-h-[85vh] overflow-hidden flex flex-col animate-in slide-in-from-bottom sm:zoom-in-95 duration-150">
            {/* Modal Header with Mobile Drag Bar */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-red-600 to-red-800 text-white shrink-0">
              <div className="w-10 h-1 bg-white/40 rounded-full mx-auto mb-2.5 sm:hidden"></div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-white/20">
                    Detailed Attempt Scorecard
                  </span>
                  <h3 className="text-base sm:text-lg font-black mt-1">
                    {selectedScorecard.testTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedScorecard(null)}
                  className="w-8 h-8 rounded-md bg-white/20 hover:bg-white/30 text-white flex items-center justify-center text-sm cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scorecard Body (Scrollable) */}
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto text-xs flex-1">
              {/* Quick Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-center">
                <div className="p-2.5 sm:p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Total Marks</div>
                  <div className="text-base sm:text-lg font-black text-red-600 mt-0.5">
                    {selectedScorecard.score} / {selectedScorecard.totalMarks}
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Accuracy</div>
                  <div className="text-base sm:text-lg font-black text-emerald-600 mt-0.5">
                    {selectedScorecard.accuracy}%
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">All India Rank</div>
                  <div className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                    #{selectedScorecard.airRank}
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Percentile</div>
                  <div className="text-base sm:text-lg font-black text-blue-600 mt-0.5">
                    {selectedScorecard.percentile}%
                  </div>
                </div>
              </div>

              {/* Questions Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                  <span>Correct: {selectedScorecard.correctCount}</span>
                </div>
                <div className="flex items-center gap-1.5 text-red-700 font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0"></span>
                  <span>Incorrect: {selectedScorecard.incorrectCount}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-500 font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300 shrink-0"></span>
                  <span>Unattempted: {selectedScorecard.unattemptedCount}</span>
                </div>
                <div className="text-slate-600 font-bold">
                  Time: {selectedScorecard.timeSpentMinutes} mins
                </div>
              </div>

              {/* Subject Breakdown Table */}
              <div>
                <h4 className="font-bold text-slate-900 mb-2">Subject-Wise Marks vs Topper</h4>
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[340px]">
                    <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Subject</th>
                        <th className="py-2.5 px-3">Your Score</th>
                        <th className="py-2.5 px-3">Accuracy</th>
                        <th className="py-2.5 px-3">Topper Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedScorecard.subjectBreakdown.map((sub, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{sub.subject}</td>
                          <td className="py-2.5 px-3 font-bold text-red-600">{sub.score}</td>
                          <td className="py-2.5 px-3 text-emerald-600 font-bold">{sub.accuracy}</td>
                          <td className="py-2.5 px-3 text-slate-500">{sub.topperScore}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2 pb-2 sm:pb-0">
                <button
                  type="button"
                  onClick={() => {
                    const attId = selectedScorecard.id;
                    setSelectedScorecard(null);
                    handleOpenSolutions(attId);
                  }}
                  className="px-4 py-2 rounded-md bg-red-600 text-white font-bold text-xs hover:bg-red-700 cursor-pointer shadow-xs"
                >
                  View Solutions
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedScorecard(null)}
                  className="px-4 py-2 rounded-md border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          5. MODAL: START MOCK TEST CONFIRMATION (Responsive Mobile Bottom-Sheet & Desktop Dialog)
      ========================================================================== */}
      {testToStart && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white rounded-t-2xl sm:rounded-xl border-t sm:border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] sm:max-h-[85vh] overflow-hidden flex flex-col animate-in slide-in-from-bottom sm:zoom-in-95 duration-150">
            {/* Modal Header with Mobile Drag Bar */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-red-600 to-red-800 text-white shrink-0">
              <div className="w-10 h-1 bg-white/40 rounded-full mx-auto mb-2.5 sm:hidden"></div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-white/20">
                    Ready to Start CBT Exam
                  </span>
                  <h3 className="text-base font-black mt-1">
                    {testToStart.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTestToStart(null)}
                  className="w-8 h-8 rounded-md bg-white/20 hover:bg-white/30 text-white flex items-center justify-center text-sm cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-center">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Questions</div>
                  <div className="font-black text-slate-900">
                    {testToStart.savedQuestionsCount ?? testToStart.questions} Qs
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Duration</div>
                  <div className="font-black text-slate-900">{testToStart.durationMinutes} Mins</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Total Marks</div>
                  <div className="font-black text-slate-900">{testToStart.totalMarks} Marks</div>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1.5 leading-relaxed">
                <div className="font-bold flex items-center gap-1.5">
                  <span>⚠️ Important Exam Instructions:</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-800">
                  <li>Each correct question awards marks according to {testToStart.category} guidelines.</li>
                  <li>
                    Negative marking:{" "}
                    <strong>{testToStart.negativeMarking || "No negative marking"}</strong> applies as configured.
                  </li>
                  <li>Do not switch tabs or minimize the browser window during the live mock session.</li>
                  <li>Your responses are automatically evaluated and saved to database on submit.</li>
                </ul>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 pb-2 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setTestToStart(null)}
                  className="px-4 py-2 rounded-md border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const starting = testToStart;
                    setTestToStart(null);
                    if (!starting) return;
                    const targetId = String(starting.dbId ?? starting.id);
                    router.push(`/login/dashboard/exam/${targetId}`);
                  }}
                  className="px-5 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                >
                  <span>I am Ready to Begin</span>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          6. MODAL: COMPLETE STUDENT PROFILE (Educational & Address Details)
      ========================================================================== */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-xl w-full max-w-xl max-h-[92vh] sm:max-h-[85vh] overflow-hidden flex flex-col animate-in slide-in-from-bottom sm:zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h3 className="text-base font-bold text-slate-900">Complete Profile</h3>
                <p className="text-xs text-slate-500 mt-0.5">Enter your education and address details</p>
              </div>
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center text-sm cursor-pointer transition"
              >
                ✕
              </button>
            </div>

            {/* Modal Body: Scrollable Form */}
            <form onSubmit={handleSaveProfile} className="p-5 space-y-5 overflow-y-auto flex-1 text-xs">
              {/* Section 1: Education */}
              <div className="space-y-3">
                <div className="border-b border-slate-100 pb-1.5">
                  <h4 className="font-semibold text-slate-800 text-xs uppercase tracking-wider">
                    Education Details
                  </h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700 block">
                      Qualification <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={profileForm.highestQualification}
                      onChange={(e) => setProfileForm({ ...profileForm, highestQualification: e.target.value })}
                      className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none cursor-pointer transition"
                      required
                    >
                      <option value="10th Standard (Matriculation)">10th Standard</option>
                      <option value="12th Standard / Intermediate (10+2)">12th Standard / Intermediate</option>
                      <option value="Diploma / Polytechnic">Diploma</option>
                      <option value="Bachelor's Degree (Graduation)">Graduation (Bachelor&apos;s)</option>
                      <option value="Master's Degree (Post-Graduation)">Post-Graduation (Master&apos;s)</option>
                      <option value="Doctorate / Ph.D">Doctorate / Ph.D</option>
                      <option value="Other Certification Course">Other</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-slate-700 block">
                      Stream / Specialization <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Science, Arts, Commerce"
                      value={profileForm.streamSpecialization}
                      onChange={(e) => setProfileForm({ ...profileForm, streamSpecialization: e.target.value })}
                      className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none transition placeholder:text-slate-400"
                      required
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-medium text-slate-700 block">
                      College / School / Board <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="College or board name"
                      value={profileForm.collegeUniversity}
                      onChange={(e) => setProfileForm({ ...profileForm, collegeUniversity: e.target.value })}
                      className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none transition placeholder:text-slate-400"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-slate-700 block">
                      Passing Year <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={profileForm.passingYear}
                      onChange={(e) => setProfileForm({ ...profileForm, passingYear: e.target.value })}
                      className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none cursor-pointer transition"
                      required
                    >
                      {["2026", "2025", "2024", "2023", "2022", "2021", "2020", "2019", "2018", "2017 & Earlier"].map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-slate-700 block">
                      Percentage / CGPA <span className="text-slate-400 text-[10px]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 75% or 8.0"
                      value={profileForm.scorePercentage}
                      onChange={(e) => setProfileForm({ ...profileForm, scorePercentage: e.target.value })}
                      className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none transition placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Address */}
              <div className="space-y-3 pt-1">
                <div className="border-b border-slate-100 pb-1.5">
                  <h4 className="font-semibold text-slate-800 text-xs uppercase tracking-wider">
                    Address Details
                  </h4>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="font-medium text-slate-700 block">
                      Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="House no., street, locality"
                      value={profileForm.addressLine}
                      onChange={(e) => setProfileForm({ ...profileForm, addressLine: e.target.value })}
                      className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none transition placeholder:text-slate-400"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="font-medium text-slate-700 block">
                        City <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="City"
                        value={profileForm.city}
                        onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                        className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none transition placeholder:text-slate-400"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-medium text-slate-700 block">
                        State <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={profileForm.state}
                        onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                        className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none cursor-pointer transition"
                        required
                      >
                        {[
                          "Andhra Pradesh",
                          "Arunachal Pradesh",
                          "Assam",
                          "Bihar",
                          "Chandigarh",
                          "Chhattisgarh",
                          "Delhi (NCT)",
                          "Goa",
                          "Gujarat",
                          "Haryana",
                          "Himachal Pradesh",
                          "Jammu & Kashmir",
                          "Jharkhand",
                          "Karnataka",
                          "Kerala",
                          "Madhya Pradesh",
                          "Maharashtra",
                          "Manipur",
                          "Meghalaya",
                          "Mizoram",
                          "Nagaland",
                          "Odisha",
                          "Punjab",
                          "Rajasthan",
                          "Sikkim",
                          "Tamil Nadu",
                          "Telangana",
                          "Tripura",
                          "Uttar Pradesh",
                          "Uttarakhand",
                          "West Bengal",
                          "Other Union Territory",
                        ].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-medium text-slate-700 block">
                        PIN Code <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="PIN Code"
                        value={profileForm.pincode}
                        onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value.replace(/\D/g, "") })}
                        className="w-full bg-slate-50/50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg px-3 py-2 text-xs font-normal text-slate-900 outline-none transition placeholder:text-slate-400"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-xs shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSavingProfile ? (
                    <>
                      <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                      </svg>
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Profile</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* =========================================================================
          5. NATIVE APP-LIKE BOTTOM NAVIGATION BAR (Mobile & Tablet: lg:hidden)
          - Provides instantaneous 1-tap navigation across core student sections
          - Styled identically to modern mobile exam apps (Testbook, Adda247, Unacademy)
      ========================================================================== */}
      <nav
        aria-label="Mobile Bottom App Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-2 py-1.5"
      >
        <div className="flex items-center justify-around max-w-lg mx-auto">
          {/* Tab 1: Overview */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("overview");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors cursor-pointer min-w-[54px] ${
              activeSection === "overview"
                ? "text-red-600 font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <div className="relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={activeSection === "overview" ? 2.5 : 2}
                  d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                />
              </svg>
              {activeSection === "overview" && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-600"></span>
              )}
            </div>
            <span className="text-[10px] mt-1 tracking-tight">Overview</span>
          </button>

          {/* Tab 2: Tests */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("my-tests");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors cursor-pointer min-w-[54px] relative ${
              activeSection === "my-tests"
                ? "text-red-600 font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <div className="relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={activeSection === "my-tests" ? 2.5 : 2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              <span className="absolute -top-1.5 -right-2 px-1 rounded-full bg-red-600 text-white text-[9px] font-black leading-none py-0.5">
                {enrolledMyTests.length}
              </span>
              {activeSection === "my-tests" && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-600"></span>
              )}
            </div>
            <span className="text-[10px] mt-1 tracking-tight">Mock Tests</span>
          </button>

          {/* Tab 3: Live CBT */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("live-cbt");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors cursor-pointer min-w-[54px] relative ${
              activeSection === "live-cbt"
                ? "text-red-600 font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <div className="relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={activeSection === "live-cbt" ? 2.5 : 2}
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              {activeSection === "live-cbt" && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-600"></span>
              )}
            </div>
            <span className="text-[10px] mt-1 tracking-tight">Live CBT</span>
          </button>

          {/* Tab 4: Analytics */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("analytics");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors cursor-pointer min-w-[54px] ${
              activeSection === "analytics"
                ? "text-red-600 font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <div className="relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={activeSection === "analytics" ? 2.5 : 2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
              {activeSection === "analytics" && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-600"></span>
              )}
            </div>
            <span className="text-[10px] mt-1 tracking-tight">Analytics</span>
          </button>

          {/* Tab 5: Menu / Drawer */}
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-2 rounded-lg transition-colors cursor-pointer min-w-[54px] text-slate-500 hover:text-slate-800 font-medium"
          >
            <div className="relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </div>
            <span className="text-[10px] mt-1 tracking-tight">Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
