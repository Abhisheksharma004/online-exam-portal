"use client";

import React, { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ToastProvider";
import TopAlertBar from "@/components/TopAlertBar";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import StatsBar from "@/components/StatsBar";
import CategoryFilter from "@/components/CategoryFilter";
import MockTestsSection from "@/components/MockTestsSection";
import LiveCbtDemo from "@/components/LiveCbtDemo";
import FeaturesSection from "@/components/FeaturesSection";
import TestimonialsSection from "@/components/TestimonialsSection";
import FaqSection from "@/components/FaqSection";
import CtaBanner from "@/components/CtaBanner";
import Footer from "@/components/Footer";
import { ExamCategory, MockTest } from "@/types/exam";

interface PortalStats {
  categoriesCount: number;
  testsCount: number;
  questionsCount: number;
  studentsCount: number;
}

const subscribeStorage = (callback: () => void) => {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
};

const getStudentSnapshot = () => {
  try {
    return localStorage.getItem("yet_student_name");
  } catch {
    return null;
  }
};

const getStudentTargetSnapshot = () => {
  try {
    return localStorage.getItem("yet_student_target");
  } catch {
    return null;
  }
};

const getServerSnapshot = () => null;

export default function HomePage() {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [readyOnly, setReadyOnly] = useState(false);
  const [loggedOut, setLoggedOut] = useState(false);
  const [dbCategories, setDbCategories] = useState<ExamCategory[]>([]);
  const [liveTests, setLiveTests] = useState<MockTest[]>([]);
  const [portalStats, setPortalStats] = useState<PortalStats>({
    categoriesCount: 0,
    testsCount: 0,
    questionsCount: 0,
    studentsCount: 0,
  });
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  const loadPublicCatalog = useCallback(async () => {
    try {
      const [catRes, testsRes] = await Promise.all([
        fetch("/api/exam-categories", { cache: "no-store" }),
        fetch("/api/mock-tests", { cache: "no-store" }),
      ]);
      const catData = await catRes.json();
      if (catRes.ok && catData.success && Array.isArray(catData.categories)) {
        setDbCategories(catData.categories);
      }
      const testsData = await testsRes.json();
      if (testsRes.ok && testsData.success && Array.isArray(testsData.tests)) {
        setLiveTests(testsData.tests);
        if (testsData.stats) {
          setPortalStats({
            categoriesCount: Number(testsData.stats.categoriesCount) || 0,
            testsCount: Number(testsData.stats.testsCount) || testsData.tests.length,
            questionsCount: Number(testsData.stats.questionsCount) || 0,
            studentsCount: Number(testsData.stats.studentsCount) || 0,
          });
        }
      }
    } catch {
      // keep existing state on transient error
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPublicCatalog();
    }, 0);

    const handleFocus = () => {
      void loadPublicCatalog();
    };
    window.addEventListener("focus", handleFocus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadPublicCatalog]);

  // Verify student cookie session in background so Navbar stays accurate
  useEffect(() => {
    let isMounted = true;
    fetch("/api/student/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data) return;
        if (data.authenticated === false) {
          try {
            localStorage.removeItem("yet_student_name");
            localStorage.removeItem("yet_student_target");
            localStorage.removeItem("yet_student_email");
            localStorage.removeItem("yet_student_phone");
          } catch {
            // safe fallback
          }
          setLoggedOut(true);
        } else if (data.authenticated && data.user) {
          try {
            if (data.user.name) localStorage.setItem("yet_student_name", data.user.name);
            if (data.user.targetExam) localStorage.setItem("yet_student_target", data.user.targetExam);
          } catch {
            // safe fallback
          }
          setLoggedOut(false);
        }
      })
      .catch(() => undefined);

    return () => {
      isMounted = false;
    };
  }, []);

  const publicCategories: ExamCategory[] = [
    {
      id: "ALL",
      name: "All Exams",
      icon: "all",
      count: `${liveTests.length} Active Tests`,
    },
    ...dbCategories,
  ];

  const storedUser = useSyncExternalStore(subscribeStorage, getStudentSnapshot, getServerSnapshot);
  const storedTarget = useSyncExternalStore(subscribeStorage, getStudentTargetSnapshot, getServerSnapshot);
  const loggedInUser = loggedOut ? null : storedUser;
  const loggedInTarget = loggedOut ? null : storedTarget;

  const handleLogout = () => {
    try {
      localStorage.removeItem("yet_student_name");
      localStorage.removeItem("yet_student_target");
      localStorage.removeItem("yet_student_email");
      localStorage.removeItem("yet_student_phone");
    } catch {
      // safe fallback
    }
    void fetch("/api/student/logout", { method: "POST" }).catch(() => undefined);
    setLoggedOut(true);
    toast.success("Logged out successfully.");
  };

  // Smooth scroll to any section with sticky navbar offset
  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      const headerOffset = 84;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: "smooth",
      });
    }
  };

  const scrollToTests = () => scrollToSection("mock-tests");

  // Launch test directly for signed-in student, or route to login
  const handleStartTest = (test?: MockTest) => {
    if (test && (test.savedQuestionsCount ?? 0) === 0) {
      toast.info(`"${test.title}" questions are being finalized. Check back soon!`);
      return;
    }

    if (!loggedInUser) {
      toast.info("Please sign in to attempt this mock test.");
      router.push("/login");
      return;
    }

    if (test && (test.savedQuestionsCount ?? 0) > 0) {
      router.push(`/login/dashboard/exam/${test.dbId ?? test.id}`);
      return;
    }

    router.push("/login/dashboard");
  };

  const featuredTest =
    liveTests.find((t) => t.isFree && (t.savedQuestionsCount ?? 0) > 0) ||
    liveTests.find((t) => (t.savedQuestionsCount ?? 0) > 0) ||
    liveTests[0];

  // Filtered Tests
  const filteredTests = liveTests.filter((test) => {
    const matchesCat =
      selectedCategory === "ALL" ||
      test.category.trim().toLowerCase() === selectedCategory.trim().toLowerCase();
    const matchesReady = !readyOnly || (test.savedQuestionsCount ?? 0) > 0;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      test.title.toLowerCase().includes(q) ||
      test.examName.toLowerCase().includes(q) ||
      test.category.toLowerCase().includes(q) ||
      (test.sections || []).some((sec) => sec.name.toLowerCase().includes(q));
    return matchesCat && matchesReady && matchesQuery;
  });

  const handlePopularExamClick = (keyword: string) => {
    const matchingCategory = dbCategories.find(
      (cat) =>
        cat.id.toLowerCase().includes(keyword.toLowerCase()) ||
        cat.name.toLowerCase().includes(keyword.toLowerCase())
    );
    if (matchingCategory) {
      setSelectedCategory(matchingCategory.id);
      setSearchQuery("");
    } else {
      setSelectedCategory("ALL");
      setSearchQuery(keyword);
    }
    scrollToTests();
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-gray-900 flex flex-col font-sans selection:bg-red-100 selection:text-red-700">
      {/* 1. Top Alert Notification Bar */}
      <TopAlertBar
        onQuickAction={() => handleStartTest(featuredTest)}
        featuredTest={featuredTest}
        testsCount={liveTests.length}
      />

      {/* 2. Navigation Header */}
      <Navbar
        onStartFreeTestClick={() => handleStartTest()}
        userName={loggedInUser}
        targetExam={loggedInTarget}
        onLogout={handleLogout}
      />

      {/* 3. Hero Section */}
      <HeroSection
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onSearchSubmit={scrollToTests}
        onExploreTestsClick={scrollToTests}
        onStartFeaturedTest={(test) => handleStartTest(test)}
        featuredTest={featuredTest}
        quickCategories={dbCategories.slice(0, 5)}
        onQuickCategoryClick={(catId) => {
          setSelectedCategory(catId);
          setSearchQuery("");
          scrollToTests();
        }}
      />

      {/* 4. Stats Counter Bar */}
      <StatsBar
        categoriesCount={portalStats.categoriesCount || dbCategories.length}
        testsCount={portalStats.testsCount || liveTests.length}
        questionsCount={portalStats.questionsCount}
        studentsCount={portalStats.studentsCount}
        loading={categoriesLoading}
      />

      {/* 5. Exam Categories Filter */}
      <CategoryFilter
        categories={publicCategories}
        selectedCategory={selectedCategory}
        loading={categoriesLoading}
        onSelectCategory={(catId) => {
          setSelectedCategory(catId);
          scrollToTests();
        }}
      />

      {/* 6. Mock Tests Listing Grid */}
      <MockTestsSection
        tests={filteredTests}
        categories={publicCategories}
        selectedCategory={selectedCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        readyOnly={readyOnly}
        onToggleReadyOnly={setReadyOnly}
        loading={categoriesLoading}
        onSelectCategory={setSelectedCategory}
        onResetFilters={() => {
          setSelectedCategory("ALL");
          setSearchQuery("");
          setReadyOnly(false);
        }}
        onStartTest={(test) => handleStartTest(test)}
      />

      {/* 7. Interactive Live CBT Demo */}
      <LiveCbtDemo onOpenFullTest={() => handleStartTest(featuredTest)} />

      {/* 8. Features (Why Choose Us) */}
      <FeaturesSection />

      {/* 9. Aspirant Testimonials */}
      <TestimonialsSection />

      {/* 10. FAQs */}
      <FaqSection />

      {/* 11. Bottom CTA Banner */}
      <CtaBanner
        onStartFreeClick={() => handleStartTest(featuredTest)}
        onLoginClick={() => router.push(loggedInUser ? "/login/dashboard" : "/login")}
      />

      {/* 12. Footer */}
      <Footer onSelectExam={handlePopularExamClick} onNavigateSection={scrollToSection} />
    </div>
  );
}
