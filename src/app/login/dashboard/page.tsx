"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ExamCategory, MockTest } from "@/types/exam";
import { toast } from "@/components/ToastProvider";
import { downloadAnswerKeyPdf, downloadScorecardPdf } from "@/lib/answerKeyPdf";

type StudentNavSection =
  | "overview"
  | "my-tests"
  | "all-tests"
  | "analytics"
  | "solutions"
  | "settings";

interface AttemptRecord {
  id: string;
  testId: string;
  mockTestId?: number;
  testTitle: string;
  category: string;
  date: string;
  submittedAt?: string;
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

interface AttemptReviewQuestion {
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
    passTier: "Free Starter",
    preferredLanguage: "English",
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
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingScorecardPdf, setIsDownloadingScorecardPdf] = useState(false);
  const [scorecardModalTab, setScorecardModalTab] = useState<"scorecard" | "leaderboard">("scorecard");
  const [leaderboardEntries, setLeaderboardEntries] = useState<
    Array<{
      rank: number;
      attemptId: string;
      studentName: string;
      score: number;
      totalMarks: number;
      accuracy: number;
      timeSpentMinutes: number;
      isCurrentStudent: boolean;
    }>
  >([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [recentSearch, setRecentSearch] = useState("");
  const [showAllRecentAttempts, setShowAllRecentAttempts] = useState(false);
  const [unenrollingTestKey, setUnenrollingTestKey] = useState<string | null>(null);
  const [savedDraftKeys, setSavedDraftKeys] = useState<string[]>([]);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [inProgressDraftTest, setInProgressDraftTest] = useState<MockTest | null>(null);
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
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [testCategory, setTestCategory] = useState("ALL");
  const [testSearch, setTestSearch] = useState("");
  const [testStatusFilter, setTestStatusFilter] = useState<"all" | "free" | "attempted">("all");
  const [allTestsCategory, setAllTestsCategory] = useState("ALL");
  const [allTestsSearch, setAllTestsSearch] = useState("");
  const [allTestsTier, setAllTestsTier] = useState<"all" | "free" | "pro">("all");
  const [enrolledTestKeys, setEnrolledTestKeys] = useState<string[]>([]);
  const [enrollingTestKey, setEnrollingTestKey] = useState<string | null>(null);
  // Real Attempt History & Attempt Review State (Synced from MySQL)
  const [attemptHistory, setAttemptHistory] = useState<AttemptRecord[]>([]);
  const [selectedSolutionAttemptId, setSelectedSolutionAttemptId] = useState<string>("");
  const [solutionStatusFilter, setSolutionStatusFilter] = useState<"all" | "correct" | "incorrect" | "unattempted">("all");
  const [solutionSearch, setSolutionSearch] = useState<string>("");
  const [solutionQuestionSearch, setSolutionQuestionSearch] = useState<string>("");
  const [solutionReviewQuestions, setSolutionReviewQuestions] = useState<AttemptReviewQuestion[]>([]);
  const [solutionAttemptMeta, setSolutionAttemptMeta] = useState<AttemptRecord | null>(null);
  const [solutionLoading, setSolutionLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;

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
      ])
        .then(([catData, testsData, enrollData, attData]) => {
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
          }
        })
        .catch(() => {
          // safe fallback
        })
        .finally(() => {
          if (isMounted) {
            setIsCatalogLoading(false);
          }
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

  // Detect any in-progress exam drafts saved in sessionStorage
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (typeof window === "undefined" || liveMockTests.length === 0) {
          setInProgressDraftTest(null);
          setSavedDraftKeys([]);
          return;
        }
        let foundTest: MockTest | null = null;
        const foundKeys: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (!key || !key.startsWith("yet_exam_draft_")) continue;
          const draftId = key.replace("yet_exam_draft_", "");
          foundKeys.push(draftId);
          if (!foundTest) {
            const match = liveMockTests.find(
              (t) =>
                (t.savedQuestionsCount || 0) > 0 &&
                (String(t.dbId ?? "") === draftId || String(t.id) === draftId)
            );
            if (match) {
              foundTest = match;
            }
          }
        }
        setSavedDraftKeys(foundKeys);
        setInProgressDraftTest(foundTest);
      } catch {
        setSavedDraftKeys([]);
        setInProgressDraftTest(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [liveMockTests]);

  // Modals & Interactive States
  const [selectedScorecard, setSelectedScorecard] = useState<AttemptRecord | null>(null);
  const [testToStart, setTestToStart] = useState<MockTest | null>(null);
  const [selectedSolutionSubject, setSelectedSolutionSubject] = useState("ALL");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
        setIsSidebarOpen(false);
        setSelectedScorecard(null);
        setTestToStart(null);
        setIsProfileModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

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
            preferredLanguage: data.user.preferredLanguage || prev.preferredLanguage,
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

  // Load real question-by-question review for a submitted attempt
  const loadAttemptSolutions = async (attemptId: string) => {
    if (!attemptId) return;
    setSelectedSolutionAttemptId(attemptId);
    setSelectedSolutionSubject("ALL");
    setSolutionStatusFilter("all");
    setSolutionReviewQuestions([]);
    setSolutionAttemptMeta(null);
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

  // Save Candidate Preferences (Name, Target Exam, Preferred Language) to MySQL
  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentProfile.name.trim() || studentProfile.name.trim().length < 2) {
      toast.error("Please enter a valid full name (at least 2 characters).");
      return;
    }
    setIsSavingPrefs(true);
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: studentProfile.name.trim(),
          targetExam: studentProfile.targetExam,
          preferredLanguage: studentProfile.preferredLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save preferences.");
      }
      if (data.user) {
        setStudentProfile((prev) => ({
          ...prev,
          name: data.user.name || prev.name,
          targetExam: data.user.targetExam || prev.targetExam,
          preferredLanguage: data.user.preferredLanguage || prev.preferredLanguage,
        }));
        try {
          if (data.user.name) localStorage.setItem("yet_student_name", data.user.name);
          if (data.user.targetExam) localStorage.setItem("yet_student_target", data.user.targetExam);
        } catch {
          // ignore
        }
      }
      toast.success("Preferences saved to your profile!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setIsSavingPrefs(false);
    }
  };

  // Open Scorecard Modal & Fetch Real Top-10 Leaderboard for this Test
  const openScorecardWithLeaderboard = async (att: AttemptRecord) => {
    setSelectedScorecard(att);
    setScorecardModalTab("scorecard");
    setLeaderboardEntries([]);

    const matchedTest = liveMockTests.find(
      (t) => t.id === att.testId || String(t.dbId ?? "") === String(att.mockTestId ?? att.testId)
    );
    const targetMockId =
      att.mockTestId ||
      matchedTest?.dbId ||
      (Number.isInteger(Number(att.testId)) ? Number(att.testId) : 0);

    if (!targetMockId) return;

    setLeaderboardLoading(true);
    try {
      const res = await fetch(
        `/api/student/attempts?leaderboardMockTestId=${encodeURIComponent(String(targetMockId))}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.leaderboard)) {
          setLeaderboardEntries(data.leaderboard);
        }
      }
    } catch {
      // safe fallback
    } finally {
      setLeaderboardLoading(false);
    }
  };

  // Direct Scorecard `.pdf` File Download with Logo + Watermark
  const handleDownloadScorecardPdf = async (card: AttemptRecord) => {
    if (isDownloadingScorecardPdf) return;
    setIsDownloadingScorecardPdf(true);
    try {
      await downloadScorecardPdf({
        id: card.id,
        testTitle: card.testTitle,
        category: card.category,
        date: card.date,
        score: card.score,
        totalMarks: card.totalMarks,
        accuracy: card.accuracy,
        percentile: card.percentile,
        airRank: card.airRank,
        totalCandidates: card.totalCandidates,
        timeSpentMinutes: card.timeSpentMinutes,
        correctCount: card.correctCount,
        incorrectCount: card.incorrectCount,
        unattemptedCount: card.unattemptedCount,
        subjectBreakdown: card.subjectBreakdown || [],
        studentName: studentProfile.name,
        studentEmail: studentProfile.email,
      });
      toast.success("Scorecard PDF downloaded!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to generate Scorecard PDF.");
    } finally {
      setIsDownloadingScorecardPdf(false);
    }
  };

  // Download Direct Multi-Page `.pdf` File for Answer Key & Solutions
  const handleDownloadAnswerKey = async () => {
    if (isDownloadingPdf) return;
    if (solutionReviewQuestions.length === 0) {
      toast.info("No questions available to download.");
      return;
    }

    setIsDownloadingPdf(true);
    try {
      const meta =
        solutionAttemptMeta ||
        attemptHistory.find((a) => a.id === selectedSolutionAttemptId) ||
        null;

      await downloadAnswerKeyPdf(solutionReviewQuestions, {
        testTitle: meta?.testTitle || "Mock Test Answer Key",
        category: meta?.category,
        date: meta?.date,
        score: meta?.score,
        totalMarks: meta?.totalMarks,
        accuracy: meta?.accuracy,
        airRank: meta?.airRank,
        correctCount: meta?.correctCount,
        incorrectCount: meta?.incorrectCount,
        unattemptedCount: meta?.unattemptedCount,
        studentName: studentProfile.name,
        studentEmail: studentProfile.email,
      });
      toast.success("Answer Key PDF downloaded!");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate Answer Key PDF."
      );
    } finally {
      setIsDownloadingPdf(false);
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

  // Unenroll from an enrolled Mock Test
  const handleUnenrollTest = async (test: MockTest) => {
    const testKey = String(test.dbId ?? test.id);
    const numericId = Number(test.dbId ?? test.id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      toast.error("Cannot unenroll: invalid mock test ID.");
      return;
    }

    setUnenrollingTestKey(testKey);
    try {
      const res = await fetch(
        `/api/student/enrollments?mockTestId=${encodeURIComponent(String(numericId))}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to unenroll from mock test.");
      }

      if (Array.isArray(data.enrolledTestIds)) {
        setEnrolledTestKeys(data.enrolledTestIds.map((id: number) => String(id)));
      } else {
        setEnrolledTestKeys((prev) => prev.filter((k) => k !== testKey));
      }

      setLiveMockTests((prev) =>
        prev.map((t) =>
          String(t.dbId ?? t.id) === testKey
            ? { ...t, enrolledCount: Math.max(0, (t.enrolledCount ?? 0) - 1) }
            : t
        )
      );

      showToast(`Removed "${test.title}" from My Mock Tests.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to unenroll from mock test.");
    } finally {
      setUnenrollingTestKey(null);
    }
  };

  // Change Student Account Password
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordForm.currentPassword) {
      toast.error("Please enter your current password.");
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      toast.error("New password must be at least 6 characters long.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New password and confirm password do not match.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await fetch("/api/student/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update password.");
      }
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      showToast("Password updated successfully!");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Filtered Recent Attempts for Overview Table
  const filteredRecentAttempts = attemptHistory.filter((att) => {
    const q = recentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      att.testTitle.toLowerCase().includes(q) ||
      att.category.toLowerCase().includes(q)
    );
  });
  const visibleRecentAttempts = showAllRecentAttempts
    ? filteredRecentAttempts
    : filteredRecentAttempts.slice(0, 5);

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
  const totalUnattemptedAll = attemptHistory.reduce((sum, a) => sum + a.unattemptedCount, 0);
  const totalAnsweredAll = totalCorrectAll + totalIncorrectAll;
  const totalQuestionsAll = totalAnsweredAll + totalUnattemptedAll;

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

  // Real study streak computed from distinct submission dates (UTC/local day keys)
  const realStudyStreakDays = (() => {
    const daySet = new Set<string>();
    attemptHistory.forEach((att) => {
      if (att.submittedAt) {
        const d = new Date(att.submittedAt);
        if (!Number.isNaN(d.getTime())) {
          daySet.add(
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
              d.getDate()
            ).padStart(2, "0")}`
          );
        }
      }
    });
    if (daySet.size === 0) return 0;

    const toKey = (dateObj: Date) =>
      `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(
        dateObj.getDate()
      ).padStart(2, "0")}`;

    const cursor = new Date();
    if (!daySet.has(toKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
      if (!daySet.has(toKey(cursor))) return daySet.size > 0 ? 1 : 0;
    }

    let streak = 0;
    while (daySet.has(toKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  })();

  const nextEnrolledReadyTest =
    enrolledMyTests.find(
      (t) =>
        (t.savedQuestionsCount || 0) > 0 &&
        !attemptHistory.some(
          (att) => att.testId === t.id || String(att.testId) === String(t.dbId ?? t.id)
        )
    ) ||
    enrolledMyTests.find((t) => (t.savedQuestionsCount || 0) > 0) ||
    readyMockTests[0] ||
    null;

  const recentScoreProgression = [...attemptHistory].slice(0, 6).reverse();

  // Group attempts by unique mock test so Solutions shows 1 card per test
  const groupedSolutionTests = (() => {
    const map = new Map<
      string,
      { testKey: string; latestAttempt: AttemptRecord; attempts: AttemptRecord[] }
    >();
    attemptHistory.forEach((att) => {
      const key = String(att.mockTestId ?? att.testId ?? att.testTitle);
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { testKey: key, latestAttempt: att, attempts: [att] });
      } else {
        existing.attempts.push(att);
      }
    });
    return Array.from(map.values());
  })();

  const selectedSolutionTestGroup = selectedSolutionAttemptId
    ? groupedSolutionTests.find((g) =>
        g.attempts.some((a) => a.id === selectedSolutionAttemptId)
      ) || null
    : null;

  const nameParts = studentProfile.name.trim().split(/\s+/).filter(Boolean);
  const studentInitials =
    nameParts.length >= 2
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
      : (studentProfile.name.trim().slice(0, 2) || "ST").toUpperCase();
  const studentFirstName = nameParts[0] || "Student";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-gray-900 selection:bg-red-100 selection:text-red-700">
      {/* =========================================================================
          1. TOP STUDENT NAVIGATION HEADER (Clean full-width bar matching portal style)
      ========================================================================== */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
        {(notificationsOpen || profileMenuOpen) && (
          <div
            onClick={() => {
              setNotificationsOpen(false);
              setProfileMenuOpen(false);
            }}
            className="fixed inset-0 z-40"
            aria-hidden="true"
          />
        )}
        <div className="w-full px-3 sm:px-6">
          <div className="flex items-center justify-between gap-2 h-16">
            {/* Left: Brand & Desktop Collapse */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {/* Brand Logo Link */}
              <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group min-w-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-red-600 to-red-800 p-1.5 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform shrink-0">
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
                className="hidden lg:flex w-9 h-9 items-center justify-center rounded-full bg-white text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 border border-slate-200 transition cursor-pointer"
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
            <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-50/70 border border-red-200 text-xs font-semibold text-red-800">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
              </span>
              <span>Target: {studentProfile.targetExam}</span>
              <span className="text-gray-300">|</span>
              <span className="text-red-700 font-bold flex items-center gap-1">
                <span>
                  {realStudyStreakDays} {realStudyStreakDays === 1 ? "Day" : "Days"} Streak
                </span>
                <span className="text-[11px] font-bold text-amber-600">⚡</span>
              </span>
            </div>

            {/* Right: Quick Actions & Profile */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Profile Completion Warning Pill (visible until profile completed) */}
              {!studentProfile.isProfileCompleted && (
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 transition cursor-pointer shrink-0 shadow-2xs"
                  title="Complete Educational and Address details"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Complete Profile</span>
                </button>
              )}

              {/* Mobile Compact Study Streak Pill (md:hidden) */}
              <div
                className="flex md:hidden items-center gap-1 h-9 px-3 rounded-full bg-red-50/80 border border-red-200 text-xs font-bold text-red-700 shrink-0"
                title={`${realStudyStreakDays} Days Study Streak`}
              >
                <span className="text-amber-500">⚡</span>
                <span>{realStudyStreakDays}d</span>
              </div>

              {/* Notifications Dropdown */}
              <div className="relative z-50">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setNotificationsOpen((prev) => !prev);
                  }}
                  aria-expanded={notificationsOpen}
                  aria-label="View Student Notifications"
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center transition cursor-pointer relative ${
                    notificationsOpen
                      ? "border-red-300 bg-red-50/70 ring-2 ring-red-100 text-red-600"
                      : "border-slate-200 bg-white hover:border-red-200 hover:bg-red-50/50 text-slate-600 hover:text-red-600"
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  {(attemptHistory.length > 0 || readyMockTests.length > 0) && (
                    <span className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 w-2 h-2 rounded-full bg-red-600 ring-2 ring-white"></span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 w-auto sm:w-80 bg-white border border-slate-200 rounded-xl shadow-xl py-2.5 px-3.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                      <span className="text-xs font-bold text-gray-900 uppercase">Portal Updates</span>
                      <button
                        type="button"
                        onClick={() => setNotificationsOpen(false)}
                        className="text-[11px] text-red-600 font-semibold hover:underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="py-2 space-y-2 text-xs">
                      {inProgressDraftTest && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            router.push(
                              `/login/dashboard/exam/${inProgressDraftTest.dbId ?? inProgressDraftTest.id}`
                            );
                          }}
                          className="w-full text-left p-2.5 rounded-lg bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/80 transition cursor-pointer"
                        >
                          <div className="font-bold text-amber-800 flex items-center justify-between gap-1">
                            <span>Unfinished Test Draft Found</span>
                            <span>&rarr;</span>
                          </div>
                          <div className="text-[11px] text-gray-600 mt-0.5">
                            {inProgressDraftTest.title} is saved and ready to resume.
                          </div>
                        </button>
                      )}
                      {attemptHistory[0] && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            void openScorecardWithLeaderboard(attemptHistory[0]);
                          }}
                          className="w-full text-left p-2.5 rounded-lg bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/80 transition cursor-pointer"
                        >
                          <div className="font-bold text-emerald-700 flex items-center justify-between gap-1">
                            <span>Latest Scorecard Ready</span>
                            <span>&rarr;</span>
                          </div>
                          <div className="text-[11px] text-gray-600 mt-0.5">
                            {attemptHistory[0].testTitle}: Score {attemptHistory[0].score}/
                            {attemptHistory[0].totalMarks} (AIR #{attemptHistory[0].airRank})
                          </div>
                          <div className="text-[10px] text-gray-400 mt-1">{attemptHistory[0].date}</div>
                        </button>
                      )}
                      {readyMockTests[0] ? (
                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            setActiveSection("all-tests");
                          }}
                          className="w-full text-left p-2.5 rounded-lg bg-red-50/70 hover:bg-red-100/70 border border-red-200/80 transition cursor-pointer"
                        >
                          <div className="font-bold text-red-700 flex items-center justify-between gap-1">
                            <span>Live Mock Available</span>
                            <span>&rarr;</span>
                          </div>
                          <div className="text-[11px] text-gray-600 mt-0.5">
                            {readyMockTests[0].title} ({readyMockTests[0].questions} Qs &bull;{" "}
                            {readyMockTests[0].totalMarks} Marks)
                          </div>
                        </button>
                      ) : (
                        <div className="p-2 text-center text-gray-500">
                          No new updates right now.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Student Profile Popup Menu (No Dropdown Arrow Icon) */}
              <div className="relative z-50">
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(false);
                    setProfileMenuOpen((prev) => !prev);
                  }}
                  aria-expanded={profileMenuOpen}
                  aria-label="Open student profile menu"
                  className={`flex items-center gap-1.5 sm:gap-2 p-1 sm:pr-2.5 rounded-full border transition cursor-pointer ${
                    profileMenuOpen
                      ? "border-red-300 bg-red-50/70 ring-2 ring-red-100"
                      : "border-slate-200 bg-white hover:border-red-200 hover:bg-red-50/50"
                  }`}
                >
                  <div className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-red-600 to-red-800 text-white font-black text-[11px] flex items-center justify-center shadow-xs shrink-0">
                    <span>{studentInitials}</span>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                        studentProfile.isProfileCompleted
                          ? "bg-emerald-500"
                          : "bg-amber-400 animate-pulse"
                      }`}
                      title={
                        studentProfile.isProfileCompleted
                          ? "Profile Complete"
                          : "Profile Incomplete"
                      }
                    />
                  </div>
                  <div className="hidden sm:block xl:hidden text-left text-xs pr-0.5">
                    <div className="font-bold text-slate-900 leading-tight max-w-[90px] truncate">
                      {studentFirstName}
                    </div>
                  </div>
                  <div className="hidden xl:block text-left text-xs pr-0.5">
                    <div className="font-bold text-slate-900 leading-tight max-w-[140px] truncate">
                      {studentProfile.name}
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">{studentProfile.passTier}</div>
                  </div>
                </button>

                {profileMenuOpen && (
                  <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 w-auto sm:w-68 bg-white border border-slate-200 rounded-xl shadow-xl py-2.5 px-3 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                    <div className="pb-2.5 border-b border-slate-100 flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-red-600 to-red-800 text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0">
                        {studentInitials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 truncate">{studentProfile.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{studentProfile.email}</div>
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                            {studentProfile.passTier}
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold">
                            {totalAttemptsCount} {totalAttemptsCount === 1 ? "Test" : "Tests"} Done
                          </span>
                        </div>
                      </div>
                    </div>

                    {!studentProfile.isProfileCompleted && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            setIsProfileModalOpen(true);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold flex items-center justify-between gap-2 cursor-pointer transition"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0"></span>
                            <span>Complete Profile Now</span>
                          </span>
                          <span>&rarr;</span>
                        </button>
                      </div>
                    )}

                    <div className="py-2 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("analytics");
                          setProfileMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                        </svg>
                        <span>My Performance</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("solutions");
                          setProfileMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span>My Solutions</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("settings");
                          setProfileMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                        <span>Aspirant Profile &amp; Goals</span>
                      </button>
                      <Link
                        href="/"
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 font-semibold text-slate-700 flex items-center gap-2"
                      >
                        <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                        </svg>
                        <span>Public Portal Home</span>
                      </Link>
                    </div>
                    <div className="pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full text-left px-2 py-1.5 rounded-md text-red-600 hover:bg-red-50 font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
          className={`fixed lg:sticky top-0 lg:top-16 z-50 lg:z-30 h-dvh lg:h-[calc(100vh-4rem)] w-72 sm:w-80 lg:w-60 shrink-0 bg-white border-r border-slate-200 p-3 sm:p-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-2.5 flex flex-col justify-between transition-transform duration-200 ease-in-out shadow-2xl lg:shadow-none overflow-y-auto ${
            isSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          } ${isCollapsed ? "lg:w-[68px]" : "lg:w-60"}`}
        >
          <div>
            {/* Mobile Drawer Header: Candidate Profile & Close Button */}
            <div className="lg:hidden pb-3 mb-2 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-red-600 to-red-800 text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0">
                  {studentInitials}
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
                title={isCollapsed ? "My Performance" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                {!isCollapsed && <span>My Performance</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    My Performance
                  </div>
                )}
              </button>

              {/* 5. My Solutions */}
              <button
                type="button"
                onClick={() => {
                  setSelectedSolutionAttemptId("");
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
                title={isCollapsed ? "My Solutions" : undefined}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
                {!isCollapsed && <span>My Solutions</span>}
                {isCollapsed && (
                  <div className="absolute left-full ml-2.5 px-2 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-md shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    My Solutions &amp; Answer Keys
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
            </nav>
          </div>

          {/* Bottom Readiness Indicator Box + Quick Logout */}
          <div className="space-y-2">
            {!isCollapsed ? (
              <div className="p-3 rounded-lg bg-red-50/70 border border-red-200 text-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-red-700 uppercase tracking-wider">Avg Accuracy</span>
                  <span className="text-xs font-black text-red-600">
                    {totalAttemptsCount > 0 ? `${Math.round(avgAccuracy)}%` : "--"}
                  </span>
                </div>
                <div className="w-full bg-red-200/60 rounded-full h-1.5 mt-1.5 overflow-hidden">
                  <div
                    className="bg-red-600 h-1.5 rounded-full transition-all"
                    style={{ width: `${totalAttemptsCount > 0 ? Math.min(100, Math.round(avgAccuracy)) : 0}%` }}
                  ></div>
                </div>
                <p className="text-[10px] text-slate-500 mt-2 leading-tight">
                  {totalAttemptsCount > 0
                    ? `${totalAttemptsCount} submitted ${totalAttemptsCount === 1 ? "test" : "tests"} • ${enrolledMyTests.length} enrolled`
                    : "Enroll & submit any mock test to track your live accuracy."}
                </p>
              </div>
            ) : (
              <div
                className="flex justify-center p-2 rounded-lg bg-red-50 border border-red-200"
                title={`Avg Accuracy: ${totalAttemptsCount > 0 ? `${Math.round(avgAccuracy)}%` : "0%"}`}
              >
                <span className="text-[10px] font-black text-red-600">
                  {totalAttemptsCount > 0 ? `${Math.round(avgAccuracy)}%` : "--"}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title={isCollapsed ? "Sign Out Aspirant" : undefined}
              className={`w-full flex items-center rounded-md border border-slate-200 hover:border-red-200 hover:bg-red-50 text-red-600 font-bold text-xs transition cursor-pointer ${
                isCollapsed ? "justify-center p-2" : "justify-center gap-2 px-3 py-2"
              }`}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              {!isCollapsed && <span>Sign Out</span>}
            </button>
          </div>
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
              <div className="relative rounded-xl bg-gradient-to-r from-red-600 via-red-700 to-red-800 text-white p-4 sm:p-7 shadow-sm overflow-hidden">
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-bold text-white mb-2 max-w-full">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                      <span className="truncate">Target: {studentProfile.targetExam}</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight break-words">
                      Namaste, {studentProfile.name}!
                    </h1>
                    <p className="text-red-100 text-xs sm:text-sm mt-1 max-w-xl">
                      {totalAttemptsCount > 0 ? (
                        <>
                          You have completed <strong>{totalAttemptsCount}</strong> mock{" "}
                          {totalAttemptsCount === 1 ? "test" : "tests"} with{" "}
                          <strong>{avgAccuracy}%</strong> average accuracy across{" "}
                          <strong>{enrolledMyTests.length}</strong> enrolled tests.
                        </>
                      ) : (
                        <>
                          You have <strong>{enrolledMyTests.length}</strong> enrolled{" "}
                          {enrolledMyTests.length === 1 ? "test" : "tests"} ready. Launch a mock
                          test to generate your live scorecard and All India Rank.
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0 w-full md:w-auto min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (inProgressDraftTest) {
                          router.push(
                            `/login/dashboard/exam/${inProgressDraftTest.dbId ?? inProgressDraftTest.id}`
                          );
                        } else if (nextEnrolledReadyTest) {
                          setTestToStart(nextEnrolledReadyTest);
                        } else {
                          setActiveSection("all-tests");
                        }
                      }}
                      className="w-full sm:w-auto max-w-full px-4 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-red-700 font-black text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer overflow-hidden"
                    >
                      <svg className="w-4 h-4 text-red-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span className="truncate">
                        {inProgressDraftTest
                          ? `Resume: ${inProgressDraftTest.title}`
                          : nextEnrolledReadyTest
                            ? "Start Next Mock Test"
                            : "Explore Mock Tests"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection("all-tests")}
                      className="w-full sm:w-auto px-3.5 py-2.5 rounded-lg bg-red-900/60 hover:bg-red-900/90 text-white font-bold text-xs border border-white/20 transition cursor-pointer text-center"
                    >
                      <span>Browse All Tests</span>
                    </button>
                  </div>
                </div>

                {/* Ambient graphic accents */}
                <div className="absolute -right-10 -bottom-10 w-52 h-52 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
                <div className="absolute right-36 -top-10 w-40 h-40 bg-black/10 rounded-full blur-xl pointer-events-none"></div>
              </div>

              {/* 4 Quick Stat Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {/* 1. Tests Attempted */}
                <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">Tests Attempted</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2 sm:mt-3">
                    <div className="text-lg sm:text-2xl font-black text-slate-900 truncate">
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
                <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">Overall Accuracy</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2 sm:mt-3">
                    <div className="text-lg sm:text-2xl font-black text-slate-900 truncate">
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
                <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">National Rank</span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                      </svg>
                    </div>
                  </div>
                  <div className="mt-2 sm:mt-3">
                    <div className="text-lg sm:text-2xl font-black text-slate-900 truncate">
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
                <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs hover:border-red-200 transition flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">Test Pass</span>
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
              <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4">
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
                <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Recent Mock Test Attempts &amp; Scorecards</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Review detailed question-by-question solutions, AIR rankings, and answer keys
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
                    {attemptHistory.length > 0 && (
                      <div className="relative w-full sm:w-56">
                        <input
                          type="text"
                          value={recentSearch}
                          onChange={(e) => setRecentSearch(e.target.value)}
                          placeholder="Search attempt or exam..."
                          className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md pl-8 pr-7 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition font-medium"
                        />
                        <svg
                          className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        {recentSearch && (
                          <button
                            type="button"
                            onClick={() => setRecentSearch("")}
                            aria-label="Clear recent attempts search"
                            className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveSection("my-tests")}
                      className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-md bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <span>Explore More Mock Tests</span>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </button>
                  </div>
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
                  {filteredRecentAttempts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 font-semibold">
                      No attempts match &ldquo;{recentSearch}&rdquo;.
                    </div>
                  ) : (
                    visibleRecentAttempts.map((att) => (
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
                          onClick={() => void openScorecardWithLeaderboard(att)}
                          className="flex-1 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs text-center transition cursor-pointer shadow-2xs"
                        >
                          View Scorecard
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenSolutions(att.id)}
                          className="flex-1 py-2 rounded-md border border-slate-200 hover:border-red-200 hover:text-red-600 text-slate-700 font-bold text-xs text-center transition cursor-pointer bg-white"
                        >
                          Solutions
                        </button>
                      </div>
                    </div>
                    ))
                  )}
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
                      {filteredRecentAttempts.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-xs text-slate-500 font-semibold">
                            No attempts match &ldquo;{recentSearch}&rdquo;.
                          </td>
                        </tr>
                      ) : (
                        visibleRecentAttempts.map((att) => (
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
                              onClick={() => void openScorecardWithLeaderboard(att)}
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
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {filteredRecentAttempts.length > 5 && (
                  <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">
                      Showing {visibleRecentAttempts.length} of {filteredRecentAttempts.length} attempts
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllRecentAttempts((prev) => !prev)}
                      className="font-bold text-red-600 hover:text-red-700 cursor-pointer"
                    >
                      {showAllRecentAttempts
                        ? "Show Latest 5"
                        : `View All (${filteredRecentAttempts.length})`}
                    </button>
                  </div>
                )}
                </>
                )}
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
            <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-150">
              {/* Header & Filters */}
              <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs space-y-3.5 sm:space-y-4">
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
                      className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition font-medium"
                    />
                    <svg
                      className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    {allTestsSearch && (
                      <button
                        type="button"
                        onClick={() => setAllTestsSearch("")}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                      >
                        ✕
                      </button>
                    )}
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

                {/* Mobile Tier Filter Pills (All / Free / Pro Pass) */}
                <div className="flex sm:hidden items-center gap-1.5 pt-1 text-xs font-bold overflow-x-auto scrollbar-none">
                  <button
                    type="button"
                    onClick={() => setAllTestsTier("all")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      allTestsTier === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    All Tiers
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllTestsTier("free")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      allTestsTier === "free" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    Free Tests
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllTestsTier("pro")}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      allTestsTier === "pro" ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    Pro Pass
                  </button>
                </div>
              </div>

              {/* All Test Cards Grid */}
              {isCatalogLoading && readyMockTests.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                  {[1, 2, 3].map((skel) => (
                    <div
                      key={skel}
                      className="bg-white rounded-lg border border-slate-200 p-4 sm:p-5 space-y-3 animate-pulse"
                    >
                      <div className="flex justify-between">
                        <div className="h-4 w-24 bg-slate-200 rounded" />
                        <div className="h-4 w-16 bg-slate-200 rounded" />
                      </div>
                      <div className="h-5 w-3/4 bg-slate-200 rounded" />
                      <div className="h-14 w-full bg-slate-100 rounded-md" />
                      <div className="h-9 w-full bg-slate-200 rounded-md" />
                    </div>
                  ))}
                </div>
              ) : allTestsFiltered.length === 0 ? (
                <div className="bg-white rounded-lg p-10 border border-dashed border-slate-300 text-center space-y-2.5">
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
                  {readyMockTests.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAllTestsCategory("ALL");
                        setAllTestsSearch("");
                        setAllTestsTier("all");
                      }}
                      className="px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                  {allTestsFiltered.map((test) => (
                    <div
                      key={`all-${test.dbId ?? test.id}`}
                      className="bg-white rounded-lg border border-slate-200 hover:border-red-300 shadow-2xs hover:shadow-xs transition p-4 sm:p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-red-50 text-red-600 border border-red-200 truncate min-w-0">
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

                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mt-3.5 py-2.5 px-2 sm:px-3 rounded-md bg-slate-50 border border-slate-100 text-center text-xs">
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
                              <span>Enrolled &bull; Open My Tests</span>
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
            <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-150">
              {/* Header with Search and Category Filter */}
              <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs space-y-3.5 sm:space-y-4">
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
                      className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition font-medium"
                    />
                    <svg
                      className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    {testSearch && (
                      <button
                        type="button"
                        onClick={() => setTestSearch("")}
                        aria-label="Clear mock test search"
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                      >
                        ✕
                      </button>
                    )}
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
              {isCatalogLoading && enrolledMyTests.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                  {[1, 2, 3].map((skel) => (
                    <div
                      key={skel}
                      className="bg-white rounded-lg border border-slate-200 p-4 sm:p-5 space-y-3 animate-pulse"
                    >
                      <div className="flex justify-between">
                        <div className="h-4 w-24 bg-slate-200 rounded" />
                        <div className="h-4 w-16 bg-slate-200 rounded" />
                      </div>
                      <div className="h-5 w-3/4 bg-slate-200 rounded" />
                      <div className="h-14 w-full bg-slate-100 rounded-md" />
                      <div className="h-9 w-full bg-slate-200 rounded-md" />
                    </div>
                  ))}
                </div>
              ) : filteredTests.length === 0 ? (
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
                  {enrolledMyTests.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveSection("all-tests")}
                      className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                    >
                      Browse All Mock Test
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setTestCategory("ALL");
                        setTestSearch("");
                        setTestStatusFilter("all");
                      }}
                      className="px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                {filteredTests.map((test) => {
                  const hasAttempted = attemptHistory.some((att) => att.testId === test.id);
                  const attRecord = attemptHistory.find((att) => att.testId === test.id);
                  const testKey = String(test.dbId ?? test.id);
                  const hasDraft =
                    savedDraftKeys.includes(String(test.dbId ?? "")) ||
                    savedDraftKeys.includes(String(test.id));
                  const isUnenrolling = unenrollingTestKey === testKey;

                  return (
                    <div
                      key={test.id}
                      className="bg-white rounded-lg border border-slate-200 hover:border-red-300 shadow-2xs hover:shadow-xs transition p-4 sm:p-5 flex flex-col justify-between"
                    >
                      <div>
                        {/* Tags */}
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-red-50 text-red-600 border border-red-200 truncate">
                              {test.examName}
                            </span>
                            {hasDraft && (
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                Resume Draft
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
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
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mt-3.5 py-2.5 px-2 sm:px-3 rounded-md bg-slate-50 border border-slate-100 text-center text-xs">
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
                      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap sm:flex-nowrap items-center gap-2">
                        {hasAttempted && attRecord ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void openScorecardWithLeaderboard(attRecord)}
                              className="flex-1 py-2 rounded-md bg-white border border-slate-200 hover:border-red-200 hover:text-red-600 text-slate-700 font-bold text-xs transition cursor-pointer text-center"
                            >
                              Scorecard
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSolutions(attRecord.id)}
                              className="flex-1 py-2 rounded-md bg-white border border-slate-200 hover:border-emerald-200 hover:text-emerald-700 text-slate-700 font-bold text-xs transition cursor-pointer text-center"
                            >
                              Solutions
                            </button>
                            <button
                              type="button"
                              onClick={() => setTestToStart(test)}
                              className="flex-1 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition cursor-pointer text-center"
                            >
                              Retake
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setTestToStart(test)}
                              className={`flex-1 py-2 rounded-md ${
                                hasDraft
                                  ? "bg-amber-600 hover:bg-amber-700"
                                  : "bg-red-600 hover:bg-red-700"
                              } active:scale-98 text-white font-bold text-xs shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5`}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                              </svg>
                              <span>{hasDraft ? "Resume Draft" : "Start Mock Test"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isUnenrolling}
                              onClick={() => void handleUnenrollTest(test)}
                              title="Remove from My Mock Tests"
                              className="px-3 py-2 rounded-md border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-600 hover:text-red-600 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                            >
                              {isUnenrolling ? "..." : "Unenroll"}
                            </button>
                          </>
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
              SECTION 4: PERFORMANCE & ANALYTICS
          -------------------------------------------------------------- */}
          {activeSection === "analytics" && (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-150">
              {/* Top Header Card */}
              <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center flex-wrap gap-2">
                      <h1 className="text-lg sm:text-xl font-black text-slate-900">My Performance</h1>
                      <span className="px-2 py-0.5 rounded bg-red-50 text-red-600 border border-red-200 text-[11px] font-black">
                        {totalAttemptsCount} {totalAttemptsCount === 1 ? "Test" : "Tests"} Analyzed
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live accuracy, time management, and section mastery computed from your submitted tests
                    </p>
                  </div>

                  {totalAttemptsCount > 0 && (
                    <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveSection("solutions")}
                        className="flex-1 sm:flex-none px-3 py-2 sm:py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer text-center whitespace-nowrap"
                      >
                        My Solutions
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSection("all-tests")}
                        className="flex-1 sm:flex-none px-3 py-2 sm:py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-2xs transition cursor-pointer text-center whitespace-nowrap"
                      >
                        Explore Tests
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {totalAttemptsCount === 0 ? (
                <div className="bg-white rounded-lg p-6 sm:p-10 border border-dashed border-slate-300 text-center space-y-3 shadow-2xs">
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
                  {/* 4 Responsive Performance KPI Cards (2-col mobile, 4-col desktop) */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                    <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs flex flex-col justify-between min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">Average Score</span>
                        <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                          </svg>
                        </span>
                      </div>
                      <div className="mt-2 sm:mt-3">
                        <div className="text-lg sm:text-2xl font-black text-slate-900 truncate">
                          {avgScoreNumeric}
                          <span className="text-xs sm:text-sm font-bold text-slate-400"> / {avgTotalMarks}</span>
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 mt-0.5 truncate">
                          Avg across {totalAttemptsCount} {totalAttemptsCount === 1 ? "mock" : "mocks"}
                        </div>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs flex flex-col justify-between min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">Overall Accuracy</span>
                        <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </span>
                      </div>
                      <div className="mt-2 sm:mt-3">
                        <div className="text-lg sm:text-2xl font-black text-emerald-600 truncate">
                          {avgAccuracy}%
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mt-0.5 truncate">
                          {totalCorrectAll} Correct &bull; {totalIncorrectAll} Wrong
                        </div>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs flex flex-col justify-between min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">Question Speed</span>
                        <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </span>
                      </div>
                      <div className="mt-2 sm:mt-3">
                        <div className="text-lg sm:text-2xl font-black text-slate-900 truncate">
                          {totalAnsweredAll > 0
                            ? `${Math.round(
                                attemptHistory.reduce((sum, a) => sum + a.timeSpentMinutes * 60, 0) /
                                  totalAnsweredAll
                              )}s / Q`
                            : `${avgTimeMinutes}m`}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mt-0.5 truncate">
                          Avg {avgTimeMinutes} mins / test
                        </div>
                      </div>
                    </div>

                    <div className="bg-white rounded-lg p-3 sm:p-4 border border-slate-200 shadow-2xs flex flex-col justify-between min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11px] sm:text-xs font-bold text-slate-500 truncate">Best Rank</span>
                        <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                          </svg>
                        </span>
                      </div>
                      <div className="mt-2 sm:mt-3">
                        <div className="text-lg sm:text-2xl font-black text-red-600 truncate">
                          {bestRankAttempt ? `AIR #${bestRankAttempt.airRank}` : "--"}
                        </div>
                        <div className="text-[10px] sm:text-[11px] font-semibold text-blue-600 mt-0.5 truncate">
                          {bestRankAttempt ? `${bestRankAttempt.percentile}% Percentile` : "Rank pending"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Question Attempt Distribution Bar */}
                  {totalQuestionsAll > 0 && (
                    <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <div>
                          <h2 className="text-sm sm:text-base font-bold text-slate-900">Question Attempt Summary</h2>
                          <p className="text-[11px] sm:text-xs text-slate-500">
                            Distribution across {totalQuestionsAll} total questions in submitted mocks
                          </p>
                        </div>
                        <span className="text-[11px] font-bold text-slate-600">
                          Attempt Rate: {Math.round((totalAnsweredAll / totalQuestionsAll) * 100)}%
                        </span>
                      </div>

                      <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden flex">
                        <div
                          className="bg-emerald-500 h-full transition-all"
                          style={{ width: `${(totalCorrectAll / totalQuestionsAll) * 100}%` }}
                          title={`Correct: ${totalCorrectAll}`}
                        />
                        <div
                          className="bg-red-500 h-full transition-all"
                          style={{ width: `${(totalIncorrectAll / totalQuestionsAll) * 100}%` }}
                          title={`Incorrect: ${totalIncorrectAll}`}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-0.5 text-center sm:text-left">
                        <div className="p-2 sm:p-2.5 rounded-md bg-emerald-50 border border-emerald-100">
                          <div className="text-[10px] text-emerald-700 font-bold uppercase">Correct</div>
                          <div className="text-xs sm:text-sm font-black text-emerald-800 mt-0.5">
                            {totalCorrectAll}{" "}
                            <span className="text-[10px] font-semibold">
                              ({Math.round((totalCorrectAll / totalQuestionsAll) * 100)}%)
                            </span>
                          </div>
                        </div>
                        <div className="p-2 sm:p-2.5 rounded-md bg-red-50 border border-red-100">
                          <div className="text-[10px] text-red-700 font-bold uppercase">Incorrect</div>
                          <div className="text-xs sm:text-sm font-black text-red-800 mt-0.5">
                            {totalIncorrectAll}{" "}
                            <span className="text-[10px] font-semibold">
                              ({Math.round((totalIncorrectAll / totalQuestionsAll) * 100)}%)
                            </span>
                          </div>
                        </div>
                        <div className="p-2 sm:p-2.5 rounded-md bg-slate-50 border border-slate-200">
                          <div className="text-[10px] text-slate-600 font-bold uppercase">Skipped</div>
                          <div className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                            {totalUnattemptedAll}{" "}
                            <span className="text-[10px] font-semibold">
                              ({Math.round((totalUnattemptedAll / totalQuestionsAll) * 100)}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Strength & Weakness Matrix (Independent Clean Responsive Cards) */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Strong Sections */}
                    <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                        <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs sm:text-sm">
                          <span className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                            </svg>
                          </span>
                          <span>Strong Sections (&ge; 75% Acc)</span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black shrink-0">
                          {strongSections.length}
                        </span>
                      </div>
                      {strongSections.length === 0 ? (
                        <div className="p-4 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                          No section has crossed 75% accuracy yet. Keep practicing!
                        </div>
                      ) : (
                        <div className="space-y-2.5 text-xs">
                          {strongSections.map((sec) => (
                            <div
                              key={sec.subject}
                              className="p-2.5 sm:p-3 rounded-lg bg-emerald-50/40 border border-emerald-100 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 min-w-0 break-words">
                                  {sec.subject}
                                </span>
                                <span className="font-black text-emerald-700 shrink-0 text-[11px] sm:text-xs whitespace-nowrap">
                                  {sec.avgAccuracy}% ({sec.avgScoreLabel})
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-emerald-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-600 rounded-full"
                                  style={{ width: `${Math.min(100, Math.max(0, sec.avgAccuracy))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Focus Areas */}
                    <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                        <div className="flex items-center gap-2 text-amber-800 font-bold text-xs sm:text-sm">
                          <span className="w-6 h-6 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                          </span>
                          <span>Focus Areas (&lt; 75% Acc)</span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-black shrink-0">
                          {weakSections.length}
                        </span>
                      </div>
                      {weakSections.length === 0 ? (
                        <div className="p-4 rounded-lg bg-emerald-50/40 border border-emerald-100 text-xs text-emerald-700 font-semibold text-center">
                          Great control! All attempted sections are above 75% accuracy.
                        </div>
                      ) : (
                        <div className="space-y-2.5 text-xs">
                          {weakSections.map((sec) => (
                            <div
                              key={sec.subject}
                              className="p-2.5 sm:p-3 rounded-lg bg-amber-50/40 border border-amber-100 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 min-w-0 break-words">
                                  {sec.subject}
                                </span>
                                <span className="font-black text-amber-700 shrink-0 text-[11px] sm:text-xs whitespace-nowrap">
                                  {sec.avgAccuracy}% ({sec.avgScoreLabel})
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-amber-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-amber-500 rounded-full"
                                  style={{ width: `${Math.min(100, Math.max(0, sec.avgAccuracy))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Recent Score Progression Trend */}
                  {recentScoreProgression.length > 0 && (
                    <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2.5 border-b border-slate-100">
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-slate-900">
                            Recent Score Progression (Last {recentScoreProgression.length}{" "}
                            {recentScoreProgression.length === 1 ? "Test" : "Tests"})
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Score percentage, accuracy, and rank trend across your latest mocks
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2.5">
                        {recentScoreProgression.map((att) => {
                          const scorePct =
                            att.totalMarks > 0
                              ? Math.max(0, Math.min(100, Math.round((att.score / att.totalMarks) * 100)))
                              : 0;
                          return (
                            <div
                              key={att.id}
                              className="p-3 sm:p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs"
                            >
                              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 line-clamp-2 sm:line-clamp-none break-words">
                                    {att.testTitle}
                                  </div>
                                  <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                                    {att.category} &bull; {att.date}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 font-bold text-[11px]">
                                  <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                                    {att.score}/{att.totalMarks} ({scorePct}%)
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {att.accuracy}% Acc
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                                    AIR #{att.airRank}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void openScorecardWithLeaderboard(att)}
                                    className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer transition"
                                  >
                                    Scorecard
                                  </button>
                                </div>
                              </div>
                              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className="h-2 bg-gradient-to-r from-red-500 to-emerald-500 rounded-full transition-all"
                                  style={{ width: `${scorePct}%` }}
                                ></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 5: MY SOLUTIONS
          -------------------------------------------------------------- */}
          {activeSection === "solutions" && (
            <div className="space-y-5 animate-in fade-in duration-150">
              {!selectedSolutionAttemptId ? (
                <>
                  {/* Step 1: Test Cards Directory */}
                  <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h1 className="text-xl font-black text-slate-900">
                            My Solutions &amp; Answer Keys
                          </h1>
                          <span className="px-2 py-0.5 rounded bg-red-50 text-red-600 border border-red-200 text-[11px] font-black">
                            {groupedSolutionTests.length}{" "}
                            {groupedSolutionTests.length === 1 ? "Test" : "Tests"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Select any attempted mock test card below to view full question-by-question solutions and your marked answers
                        </p>
                      </div>

                      {groupedSolutionTests.length > 0 && (
                        <div className="relative w-full sm:w-64">
                          <input
                            type="text"
                            value={solutionSearch}
                            onChange={(e) => setSolutionSearch(e.target.value)}
                            placeholder="Search test title or category..."
                            className="w-full pl-3 pr-8 py-2 rounded-md border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 text-xs font-medium text-slate-900 outline-none"
                          />
                          {solutionSearch && (
                            <button
                              type="button"
                              onClick={() => setSolutionSearch("")}
                              aria-label="Clear solutions search"
                              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {groupedSolutionTests.length === 0 ? (
                    <div className="bg-white rounded-lg p-10 text-center border border-slate-200 space-y-3">
                      <h3 className="text-base font-bold text-slate-800">No Attempted Tests Yet</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Attempt and submit any Mock Test first — its test card and full question-by-question answer key will appear here.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveSection("all-tests")}
                        className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
                      >
                        Start a Mock Test
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                      {groupedSolutionTests
                        .filter((group) => {
                          const q = solutionSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            group.latestAttempt.testTitle.toLowerCase().includes(q) ||
                            group.latestAttempt.category.toLowerCase().includes(q)
                          );
                        })
                        .map((group) => {
                          const att = group.latestAttempt;
                          const attemptTotal = group.attempts.length;
                          return (
                            <div
                              key={group.testKey}
                              onClick={() => void loadAttemptSolutions(att.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  void loadAttemptSolutions(att.id);
                                }
                              }}
                              className="bg-white rounded-lg border border-slate-200 hover:border-red-300 hover:shadow-md p-4 sm:p-5 shadow-2xs transition flex flex-col justify-between gap-4 cursor-pointer text-left group"
                            >
                              <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-black text-[10px]">
                                      {att.category}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[10px]">
                                      {attemptTotal} {attemptTotal === 1 ? "Attempt" : "Attempts"}
                                    </span>
                                  </div>
                                  <span className="text-[11px] font-semibold text-slate-400">
                                    Latest: {att.date}
                                  </span>
                                </div>

                                <h3 className="font-black text-slate-900 text-sm sm:text-base group-hover:text-red-600 transition line-clamp-2">
                                  {att.testTitle}
                                </h3>

                                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-center">
                                  <div>
                                    <span className="text-[9px] text-slate-400 uppercase font-bold block">
                                      Latest Score
                                    </span>
                                    <span className="text-xs font-black text-slate-900">
                                      {att.score}
                                      <span className="text-[10px] text-slate-400">/{att.totalMarks}</span>
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-slate-400 uppercase font-bold block">
                                      Accuracy
                                    </span>
                                    <span className="text-xs font-black text-emerald-600">
                                      {att.accuracy}%
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-slate-400 uppercase font-bold block">
                                      Rank
                                    </span>
                                    <span className="text-xs font-black text-red-600">
                                      AIR #{att.airRank}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                  <span className="text-emerald-700">{att.correctCount} Correct</span>
                                  <span className="text-slate-300">&bull;</span>
                                  <span className="text-red-600">{att.incorrectCount} Wrong</span>
                                  <span className="text-slate-300">&bull;</span>
                                  <span className="text-slate-500">{att.unattemptedCount} Skipped</span>
                                </div>
                              </div>

                              <div className="w-full py-2 rounded-md bg-red-600 group-hover:bg-red-700 text-white font-bold text-xs text-center transition">
                                View Solutions &amp; Answer Key &rarr;
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Step 2: Detailed Test Solution & Answer Key View */}
                  <div className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
                    {/* Top Row: Back + Test Title on left, Score/Accuracy + Attempt Switcher on right */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedSolutionAttemptId("")}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer transition"
                          >
                            <span>&larr;</span>
                            <span>Back</span>
                          </button>
                          {solutionAttemptMeta?.category && (
                            <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-black text-[10px]">
                              {solutionAttemptMeta.category}
                            </span>
                          )}
                          {solutionAttemptMeta?.date && (
                            <span className="text-[11px] font-medium text-slate-400">
                              Submitted: {solutionAttemptMeta.date}
                            </span>
                          )}
                        </div>
                        <h1 className="text-base sm:text-xl font-black text-slate-900 line-clamp-2 sm:line-clamp-none break-words">
                          {solutionAttemptMeta?.testTitle ||
                            attemptHistory.find((a) => a.id === selectedSolutionAttemptId)?.testTitle ||
                            "Test Solutions"}
                        </h1>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full md:w-auto shrink-0">
                        {solutionAttemptMeta && (
                          <div className="grid grid-cols-3 sm:inline-flex items-center divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 text-xs w-full sm:w-auto text-center sm:text-left">
                            <div className="px-2 sm:px-3 py-1.5">
                              <span className="text-[9px] sm:text-[10px] text-slate-400 font-bold uppercase block sm:inline sm:mr-1.5">
                                Score
                              </span>
                              <span className="font-black text-slate-900 text-[11px] sm:text-xs">
                                {solutionAttemptMeta.score}/{solutionAttemptMeta.totalMarks}
                              </span>
                            </div>
                            <div className="px-2 sm:px-3 py-1.5">
                              <span className="text-[9px] sm:text-[10px] text-slate-400 font-bold uppercase block sm:inline sm:mr-1.5">
                                Accuracy
                              </span>
                              <span className="font-black text-emerald-600 text-[11px] sm:text-xs">
                                {solutionAttemptMeta.accuracy}%
                              </span>
                            </div>
                            <div className="px-2 sm:px-3 py-1.5">
                              <span className="text-[9px] sm:text-[10px] text-slate-400 font-bold uppercase block sm:inline sm:mr-1.5">
                                Rank
                              </span>
                              <span className="font-black text-red-600 text-[11px] sm:text-xs">
                                #{solutionAttemptMeta.airRank}
                              </span>
                            </div>
                          </div>
                        )}

                        {selectedSolutionTestGroup && selectedSolutionTestGroup.attempts.length > 1 && (
                          <select
                            aria-label="Switch test attempt"
                            value={selectedSolutionAttemptId}
                            onChange={(e) => void loadAttemptSolutions(e.target.value)}
                            className="w-full sm:w-auto px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-red-400 text-xs font-bold text-slate-800 outline-none focus:border-red-600 cursor-pointer"
                          >
                            {selectedSolutionTestGroup.attempts.map((attItem, idx) => {
                              const attemptNum = selectedSolutionTestGroup.attempts.length - idx;
                              return (
                                <option key={attItem.id} value={attItem.id}>
                                  Attempt #{attemptNum}
                                  {idx === 0 ? " (Latest)" : ""} &bull; {attItem.score}/
                                  {attItem.totalMarks} ({attItem.date})
                                </option>
                              );
                            })}
                          </select>
                        )}

                        {!solutionLoading && solutionReviewQuestions.length > 0 && (
                          <button
                            type="button"
                            disabled={isDownloadingPdf}
                            onClick={() => void handleDownloadAnswerKey()}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs shadow-2xs transition cursor-pointer"
                          >
                            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                            <span>
                              {isDownloadingPdf ? "Generating PDF..." : "Download Answer Key PDF"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Unified Single Filter Toolbar (Segmented Status Tabs + Section Dropdown) */}
                    {!solutionLoading && solutionReviewQuestions.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                        <div className="bg-slate-100 p-1 rounded-lg flex sm:inline-flex items-center gap-1 overflow-x-auto scrollbar-none w-full lg:w-auto text-[11px] sm:text-xs font-bold">
                          {(
                            [
                              {
                                key: "all",
                                dot: "bg-slate-500",
                                label: `All (${solutionReviewQuestions.length})`,
                              },
                              {
                                key: "incorrect",
                                dot: "bg-red-500",
                                label: `Incorrect (${
                                  solutionReviewQuestions.filter(
                                    (q) => q.selectedOption !== null && q.selectedOption !== q.correctOption
                                  ).length
                                })`,
                              },
                              {
                                key: "correct",
                                dot: "bg-emerald-500",
                                label: `Correct (${
                                  solutionReviewQuestions.filter(
                                    (q) => q.selectedOption !== null && q.selectedOption === q.correctOption
                                  ).length
                                })`,
                              },
                              {
                                key: "unattempted",
                                dot: "bg-slate-400",
                                label: `Skipped (${
                                  solutionReviewQuestions.filter((q) => q.selectedOption === null).length
                                })`,
                              },
                            ] as const
                          ).map((tab) => {
                            const isActive = solutionStatusFilter === tab.key;
                            return (
                              <button
                                key={tab.key}
                                type="button"
                                onClick={() => setSolutionStatusFilter(tab.key)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition whitespace-nowrap cursor-pointer ${
                                  isActive
                                    ? "bg-white text-slate-900 shadow-xs"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tab.dot}`}></span>
                                <span>{tab.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {solutionSubjectsList.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 w-full lg:w-auto">
                            <div className="relative w-full sm:w-52">
                              <input
                                type="text"
                                value={solutionQuestionSearch}
                                onChange={(e) => setSolutionQuestionSearch(e.target.value)}
                                placeholder="Find question keyword..."
                                className="w-full bg-slate-50 border border-slate-200 focus:border-red-600 focus:bg-white rounded-lg pl-8 pr-7 py-1.5 text-xs font-medium text-slate-800 outline-none"
                              />
                              <svg
                                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                              </svg>
                              {solutionQuestionSearch && (
                                <button
                                  type="button"
                                  onClick={() => setSolutionQuestionSearch("")}
                                  aria-label="Clear question search"
                                  className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                            <select
                              aria-label="Filter by Section"
                              value={selectedSolutionSubject}
                              onChange={(e) => setSelectedSolutionSubject(e.target.value)}
                              className="w-full sm:w-auto max-w-full sm:max-w-[240px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white text-xs font-bold text-slate-800 outline-none focus:border-red-600 cursor-pointer"
                            >
                              <option value="ALL">
                                All Sections ({solutionReviewQuestions.length})
                              </option>
                              {solutionSubjectsList.map((sub) => (
                                <option key={sub} value={sub}>
                                  {sub} (
                                  {solutionReviewQuestions.filter((q) => q.sectionName === sub).length})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {solutionLoading ? (
                    <div className="bg-white rounded-lg p-10 text-center border border-slate-200 text-xs font-semibold text-slate-500">
                      Loading test solutions from database...
                    </div>
                  ) : solutionReviewQuestions.length === 0 ? (
                    <div className="bg-white rounded-lg p-10 text-center border border-slate-200 space-y-3">
                      <h3 className="text-sm font-bold text-slate-800">
                        Question breakdown not available for this attempt
                      </h3>
                      <p className="text-xs text-slate-500">
                        Go back and select another submitted test card.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSolutionAttemptId("");
                          setSolutionQuestionSearch("");
                        }}
                        className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
                      >
                        &larr; Back to Test Cards
                      </button>
                    </div>
                  ) : (() => {
                    const qKeyword = solutionQuestionSearch.trim().toLowerCase();
                    const filteredQuestions = solutionReviewQuestions.filter((q) => {
                      const matchesSection =
                        selectedSolutionSubject === "ALL" ||
                        q.sectionName === selectedSolutionSubject;
                      if (!matchesSection) return false;
                      if (qKeyword) {
                        const inText = q.questionText.toLowerCase().includes(qKeyword);
                        const inExpl = (q.explanation || "").toLowerCase().includes(qKeyword);
                        const inOpts = q.options.some((opt) =>
                          opt.toLowerCase().includes(qKeyword)
                        );
                        if (!inText && !inExpl && !inOpts) return false;
                      }
                      const isSkipped = q.selectedOption === null || q.selectedOption === undefined;
                      const isCorrect = !isSkipped && q.selectedOption === q.correctOption;
                      if (solutionStatusFilter === "correct") return isCorrect;
                      if (solutionStatusFilter === "incorrect") return !isSkipped && !isCorrect;
                      if (solutionStatusFilter === "unattempted") return isSkipped;
                      return true;
                    });

                    if (filteredQuestions.length === 0) {
                      return (
                        <div className="bg-white rounded-lg p-8 text-center border border-slate-200 space-y-3">
                          <h3 className="text-sm font-bold text-slate-800">
                            No questions match the selected filters
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setSolutionStatusFilter("all");
                              setSelectedSolutionSubject("ALL");
                              setSolutionQuestionSearch("");
                            }}
                            className="px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-4">
                        {filteredQuestions.map((q) => {
                          const qNumber =
                            solutionReviewQuestions.findIndex((item) => item.id === q.id) + 1;
                          const isSkipped =
                            q.selectedOption === null || q.selectedOption === undefined;
                          const isCorrect = !isSkipped && q.selectedOption === q.correctOption;

                          return (
                            <div
                              key={q.id}
                              className="bg-white rounded-lg border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4"
                            >
                              {/* Question Header */}
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
                                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap">
                                  <span className="w-6 h-6 rounded bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0">
                                    {qNumber}
                                  </span>
                                  <span className="font-bold text-slate-800 break-words">
                                    {q.sectionName}
                                  </span>
                                  <span className="text-slate-400">&bull;</span>
                                  <span className="text-slate-500 text-[11px] shrink-0">
                                    +{q.marks} / -{q.negativeMarks}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded border whitespace-nowrap ${
                                      isSkipped
                                        ? "bg-slate-100 text-slate-600 border-slate-200"
                                        : isCorrect
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                          : "bg-red-50 text-red-700 border-red-200"
                                    }`}
                                  >
                                    {isSkipped
                                      ? "Unattempted"
                                      : isCorrect
                                        ? "Correct"
                                        : "Incorrect"}
                                  </span>
                                </div>
                              </div>

                              {/* Question Text */}
                              <div className="text-xs sm:text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-line break-words">
                                {q.questionText}
                              </div>

                              {/* Options */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                {q.options.map((opt, optIdx) => {
                                  const optCorrect = optIdx === q.correctOption;
                                  const optUserPick =
                                    q.selectedOption !== null && optIdx === q.selectedOption;

                                  return (
                                    <div
                                      key={optIdx}
                                      className={`p-2.5 sm:p-3 rounded-md border flex items-start sm:items-center justify-between gap-2 ${
                                        optCorrect
                                          ? "bg-emerald-50/80 border-emerald-300 text-emerald-900 font-bold"
                                          : optUserPick && !optCorrect
                                            ? "bg-red-50/80 border-red-300 text-red-900 font-bold"
                                            : "bg-slate-50 border-slate-200 text-slate-700"
                                      }`}
                                    >
                                      <div className="flex items-start sm:items-center gap-2 min-w-0">
                                        <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 sm:mt-0">
                                          {String.fromCharCode(65 + optIdx)}
                                        </span>
                                        <span className="break-words">{opt}</span>
                                      </div>
                                      {optCorrect && (
                                        <span className="text-[10px] font-black uppercase text-emerald-700 px-1.5 py-0.5 rounded bg-emerald-100 shrink-0 whitespace-nowrap">
                                          Correct
                                        </span>
                                      )}
                                      {optUserPick && !optCorrect && (
                                        <span className="text-[10px] font-black uppercase text-red-700 px-1.5 py-0.5 rounded bg-red-100 shrink-0 whitespace-nowrap">
                                          Your Choice
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              {q.explanation && q.explanation.trim().length > 0 && (
                                <div className="p-3 rounded-md bg-blue-50/70 border border-blue-200 text-xs text-slate-800 space-y-1">
                                  <div className="font-black text-blue-800 uppercase text-[10px]">
                                    Solution / Explanation
                                  </div>
                                  <p className="leading-relaxed whitespace-pre-line break-words">
                                    {q.explanation}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                  {solutionReviewQuestions.length > 5 && (
                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                      className="fixed bottom-20 lg:bottom-6 right-4 z-30 px-3 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-lg flex items-center gap-1 cursor-pointer transition"
                      aria-label="Scroll to top"
                    >
                      <span>&uarr;</span>
                      <span>Top</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* -------------------------------------------------------------
              SECTION 8: ASPIRANT SETTINGS
          -------------------------------------------------------------- */}
          {activeSection === "settings" && (
            <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-150">
              <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
                <h1 className="text-xl font-black text-slate-900">Aspirant Profile &amp; Preferences</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update your exam focus, language choice, and performance alerts
                </p>

                <form
                  onSubmit={(e) => void handleSavePreferences(e)}
                  className="space-y-4 mt-6 max-w-xl"
                >
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 block">Candidate Full Name</label>
                    <input
                      type="text"
                      value={studentProfile.name}
                      onChange={(e) => setStudentProfile({ ...studentProfile, name: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 rounded-md px-3.5 py-2 text-xs font-medium text-slate-900 outline-none"
                      required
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs">
                      <label className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="lang"
                          checked={studentProfile.preferredLanguage !== "Hindi"}
                          onChange={() =>
                            setStudentProfile({ ...studentProfile, preferredLanguage: "English" })
                          }
                          className="accent-red-600"
                        />
                        <span className="font-bold text-slate-800">English (Primary)</span>
                      </label>
                      <label className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="lang"
                          checked={studentProfile.preferredLanguage === "Hindi"}
                          onChange={() =>
                            setStudentProfile({ ...studentProfile, preferredLanguage: "Hindi" })
                          }
                          className="accent-red-600"
                        />
                        <span className="font-bold text-slate-800">हिन्दी (Hindi)</span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSavingPrefs}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                    >
                      {isSavingPrefs ? "Saving Preferences..." : "Save Preferences"}
                    </button>
                  </div>
                </form>

                {/* Educational & Address Details Summary Card */}
                <div className="mt-6 pt-5 border-t border-slate-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center flex-wrap gap-2">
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
                      className="w-full sm:w-auto px-3.5 py-2 rounded-md bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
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
              <div className="bg-white rounded-lg p-3.5 sm:p-5 border border-slate-200 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-sm font-black text-slate-900">Active Session &amp; Security</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Manage your logged-in device session and credentials.
                    </p>
                  </div>
                  <span className="inline-flex items-center self-start sm:self-auto gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200 shrink-0">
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

                {/* Change Password Form */}
                <form onSubmit={(e) => void handleChangePassword(e)} className="mt-5 pt-5 border-t border-slate-100 space-y-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900">Change Account Password</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Update your login password anytime (minimum 6 characters).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        value={passwordForm.currentPassword}
                        onChange={(e) =>
                          setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                        }
                        placeholder="Current password"
                        className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md px-3 py-2 text-xs font-semibold text-slate-900 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        New Password
                      </label>
                      <input
                        type="password"
                        value={passwordForm.newPassword}
                        onChange={(e) =>
                          setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))
                        }
                        placeholder="Min 6 characters"
                        className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md px-3 py-2 text-xs font-semibold text-slate-900 outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        value={passwordForm.confirmPassword}
                        onChange={(e) =>
                          setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                        }
                        placeholder="Re-enter new password"
                        className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-md px-3 py-2 text-xs font-semibold text-slate-900 outline-none"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isUpdatingPassword}
                      className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                    >
                      {isUpdatingPassword ? "Updating Password..." : "Update Password"}
                    </button>
                  </div>
                </form>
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

            {/* Modal Tab Strip: Scorecard vs Top Rankers */}
            <div className="px-4 sm:px-6 pt-3 pb-0 border-b border-slate-200 bg-slate-50 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setScorecardModalTab("scorecard")}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 transition cursor-pointer ${
                  scorecardModalTab === "scorecard"
                    ? "border-red-600 text-red-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Scorecard &amp; Breakdown
              </button>
              <button
                type="button"
                onClick={() => setScorecardModalTab("leaderboard")}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                  scorecardModalTab === "leaderboard"
                    ? "border-red-600 text-red-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <span>Top Rankers</span>
                {leaderboardEntries.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-red-100 text-red-700 text-[10px] font-black">
                    Top {leaderboardEntries.length}
                  </span>
                )}
              </button>
            </div>

            {/* Scorecard Body (Scrollable) */}
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto text-xs flex-1">
              {scorecardModalTab === "scorecard" ? (
                <>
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
                      <table className="w-full text-left text-[11px] sm:text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase text-[10px]">
                          <tr>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Subject</th>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Score</th>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Accuracy</th>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Topper</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedScorecard.subjectBreakdown.map((sub, i) => (
                            <tr key={i} className="hover:bg-slate-50">
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 font-semibold text-slate-900">{sub.subject}</td>
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 font-bold text-red-600 whitespace-nowrap">{sub.score}</td>
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 text-emerald-600 font-bold whitespace-nowrap">{sub.accuracy}</td>
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 text-slate-500 whitespace-nowrap">{sub.topperScore}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                /* Top Rankers Leaderboard View */
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-slate-900">Top 10 Leaderboard (Live MySQL Ranks)</h4>
                      <p className="text-[11px] text-slate-500">
                        Ranked by highest marks scored, then fastest completion time.
                      </p>
                    </div>
                    <span className="self-start sm:self-auto text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200 shrink-0">
                      Your AIR: #{selectedScorecard.airRank} / {selectedScorecard.totalCandidates}
                    </span>
                  </div>

                  {leaderboardLoading ? (
                    <div className="p-8 text-center text-slate-500 font-semibold border border-slate-200 rounded-lg bg-slate-50">
                      Loading live test leaderboard...
                    </div>
                  ) : leaderboardEntries.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 font-semibold border border-dashed border-slate-300 rounded-lg bg-slate-50">
                      No leaderboard entries found for this test yet.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-lg overflow-x-auto">
                      <table className="w-full text-left text-[11px] sm:text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase text-[10px]">
                          <tr>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Rank</th>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Aspirant</th>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Score</th>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3">Acc</th>
                            <th className="py-2 sm:py-2.5 px-2 sm:px-3 text-right">Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {leaderboardEntries.map((entry) => (
                            <tr
                              key={entry.attemptId}
                              className={
                                entry.isCurrentStudent
                                  ? "bg-red-50/70 font-bold"
                                  : "hover:bg-slate-50"
                              }
                            >
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 font-black whitespace-nowrap">
                                {entry.rank === 1 ? (
                                  <span className="text-amber-600">#1 Topper</span>
                                ) : entry.rank <= 3 ? (
                                  <span className="text-red-600">#{entry.rank}</span>
                                ) : (
                                  <span className="text-slate-700">#{entry.rank}</span>
                                )}
                              </td>
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 text-slate-900">
                                <span>{entry.studentName}</span>
                                {entry.isCurrentStudent && (
                                  <span className="ml-1.5 px-1.5 py-0.2 rounded bg-red-600 text-white text-[9px] font-black uppercase">
                                    You
                                  </span>
                                )}
                              </td>
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 font-bold text-red-600 whitespace-nowrap">
                                {entry.score}/{entry.totalMarks}
                              </td>
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 font-bold text-emerald-600 whitespace-nowrap">
                                {entry.accuracy}%
                              </td>
                              <td className="py-2 sm:py-2.5 px-2 sm:px-3 text-right text-slate-500 whitespace-nowrap">
                                {entry.timeSpentMinutes}m
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2 pb-2 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setSelectedScorecard(null)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-md border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer text-center order-1 sm:order-3"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={isDownloadingScorecardPdf}
                  onClick={() => void handleDownloadScorecardPdf(selectedScorecard)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs cursor-pointer text-center disabled:opacity-60 inline-flex items-center justify-center gap-1.5 order-2 sm:order-1"
                >
                  <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <span>{isDownloadingScorecardPdf ? "Generating PDF..." : "Download Scorecard PDF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const attId = selectedScorecard.id;
                    setSelectedScorecard(null);
                    handleOpenSolutions(attId);
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-md bg-red-600 text-white font-bold text-xs hover:bg-red-700 cursor-pointer shadow-xs text-center order-3 sm:order-2"
                >
                  View Solutions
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

              <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-2.5 pb-2 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setTestToStart(null)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-md border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer text-center"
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
                  className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>I am Ready to Begin</span>
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                  className="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs cursor-pointer transition text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="flex-1 sm:flex-none px-5 py-2.5 sm:py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-xs shadow-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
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
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-1 sm:px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-around max-w-2xl mx-auto">
          {/* Tab 1: Overview */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("overview");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-1 sm:px-2 sm:flex-1 rounded-lg transition-colors cursor-pointer ${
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
            <span className="text-[10px] sm:text-[11px] mt-1 tracking-tight whitespace-nowrap">Overview</span>
          </button>

          {/* Tab 2: Tests */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("my-tests");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-1 sm:px-2 sm:flex-1 rounded-lg transition-colors cursor-pointer relative ${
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
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] text-center px-1 rounded-full bg-red-600 text-white text-[9px] font-black leading-none py-0.5">
                {enrolledMyTests.length}
              </span>
              {activeSection === "my-tests" && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-600"></span>
              )}
            </div>
            <span className="text-[10px] sm:text-[11px] mt-1 tracking-tight whitespace-nowrap">Mock Tests</span>
          </button>

          {/* Tab 3: All Tests */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("all-tests");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-1 sm:px-2 sm:flex-1 rounded-lg transition-colors cursor-pointer relative ${
              activeSection === "all-tests"
                ? "text-red-600 font-bold"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <div className="relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={activeSection === "all-tests" ? 2.5 : 2}
                  d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                />
              </svg>
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] text-center px-1 rounded-full bg-slate-800 text-white text-[9px] font-black leading-none py-0.5">
                {readyMockTests.length}
              </span>
              {activeSection === "all-tests" && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-600"></span>
              )}
            </div>
            <span className="text-[10px] sm:text-[11px] mt-1 tracking-tight whitespace-nowrap">All Tests</span>
          </button>

          {/* Tab 4: Analytics */}
          <button
            type="button"
            onClick={() => {
              setActiveSection("analytics");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className={`flex flex-col items-center justify-center py-1 px-1 sm:px-2 sm:flex-1 rounded-lg transition-colors cursor-pointer ${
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
            <span className="text-[10px] sm:text-[11px] mt-1 tracking-tight whitespace-nowrap">Performance</span>
          </button>

          {/* Tab 5: Menu / Drawer */}
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-1 sm:px-2 sm:flex-1 rounded-lg transition-colors cursor-pointer text-slate-500 hover:text-slate-800 font-medium"
          >
            <div className="relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </div>
            <span className="text-[10px] sm:text-[11px] mt-1 tracking-tight whitespace-nowrap">Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
