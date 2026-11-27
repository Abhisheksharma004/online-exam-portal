"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MockTest, TestSection } from "@/types/exam";

export type AdminNavSection =
  | "overview"
  | "exam-categories"
  | "mock-tests"
  | "live-cbt"
  | "questions"
  | "aspirants"
  | "revenue"
  | "settings";

export interface AdminExamCategory {
  id: number;
  name: string;
  code: string;
  targetExams: string;
  displayCount: string;
  isActive: boolean;
  studentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExamCategoryInput {
  name: string;
  code: string;
  targetExams: string;
  displayCount: string;
  isActive: boolean;
}

export interface MockTestInput {
  title: string;
  category: string;
  examName: string;
  sections: Pick<TestSection, "name" | "questions" | "durationMinutes">[];
  totalMarks: number;
  negativeMarking: string;
  languages: string[];
  isFree: boolean;
}

interface AdminContextType {
  activeSection: AdminNavSection;
  setActiveSection: (section: AdminNavSection) => void;
  testsList: MockTest[];
  testsLoading: boolean;
  testsError: string | null;
  testsLastSyncedAt: string | null;
  totalTestsCount: number;
  refreshMockTests: (silent?: boolean) => Promise<void>;
  createMockTest: (input: MockTestInput) => Promise<MockTest>;
  updateMockTest: (dbId: number, input: Partial<MockTestInput>) => Promise<MockTest>;
  deleteMockTest: (dbId: number) => Promise<void>;
  examCategories: AdminExamCategory[];
  categoriesLoading: boolean;
  categoriesError: string | null;
  totalDbStudents: number;
  lastSyncedAt: string | null;
  refreshExamCategories: (silent?: boolean) => Promise<void>;
  createExamCategory: (input: ExamCategoryInput) => Promise<AdminExamCategory>;
  updateExamCategory: (id: number, input: Partial<ExamCategoryInput>) => Promise<AdminExamCategory>;
  deleteExamCategory: (id: number) => Promise<void>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [dashboardTab, setDashboardTab] = useState<AdminNavSection>("overview");

  // Real-time Mock Tests state backed by MySQL (zero hardcoded mock tests)
  const [testsList, setTestsList] = useState<MockTest[]>([]);
  const [testsLoading, setTestsLoading] = useState<boolean>(true);
  const [testsError, setTestsError] = useState<string | null>(null);
  const [testsLastSyncedAt, setTestsLastSyncedAt] = useState<string | null>(null);

  // Real-time Exam Categories state backed by MySQL (zero hardcoded categories)
  const [examCategories, setExamCategories] = useState<AdminExamCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [totalDbStudents, setTotalDbStudents] = useState<number>(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshExamCategories = useCallback(async (silent = false) => {
    if (!silent) {
      setCategoriesLoading(true);
    }
    try {
      const res = await fetch("/api/admin/exam-categories", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load exam categories.");
      }
      setExamCategories(Array.isArray(data.categories) ? data.categories : []);
      setTotalDbStudents(typeof data.totalStudents === "number" ? data.totalStudents : 0);
      setLastSyncedAt(data.syncedAt || new Date().toISOString());
      setCategoriesError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Database sync error";
      setCategoriesError(message);
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const refreshMockTests = useCallback(async (silent = false) => {
    if (!silent) {
      setTestsLoading(true);
    }
    try {
      const res = await fetch("/api/admin/mock-tests", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load mock tests.");
      }
      setTestsList(Array.isArray(data.tests) ? data.tests : []);
      setTestsLastSyncedAt(data.syncedAt || new Date().toISOString());
      setTestsError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Database sync error";
      setTestsError(message);
    } finally {
      setTestsLoading(false);
    }
  }, []);

  // Initial DB sync + real-time polling every 10s & focus sync
  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshExamCategories(false);
      void refreshMockTests(false);
    }, 0);

    const pollInterval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refreshExamCategories(true);
        void refreshMockTests(true);
      }
    }, 10000);

    const handleFocus = () => {
      void refreshExamCategories(true);
      void refreshMockTests(true);
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      clearTimeout(timer);
      clearInterval(pollInterval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshExamCategories, refreshMockTests]);

  const createExamCategory = useCallback(
    async (input: ExamCategoryInput): Promise<AdminExamCategory> => {
      const res = await fetch("/api/admin/exam-categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.category) {
        throw new Error(data.error || "Failed to create exam category.");
      }
      setExamCategories((prev) => [data.category, ...prev]);
      setLastSyncedAt(new Date().toISOString());
      return data.category;
    },
    []
  );

  const updateExamCategory = useCallback(
    async (id: number, input: Partial<ExamCategoryInput>): Promise<AdminExamCategory> => {
      const res = await fetch(`/api/admin/exam-categories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.category) {
        throw new Error(data.error || "Failed to update exam category.");
      }
      setExamCategories((prev) =>
        prev.map((item) => (item.id === id ? data.category : item))
      );
      setLastSyncedAt(new Date().toISOString());
      return data.category;
    },
    []
  );

  const deleteExamCategory = useCallback(async (id: number): Promise<void> => {
    const res = await fetch(`/api/admin/exam-categories/${id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to delete exam category.");
    }
    setExamCategories((prev) => prev.filter((item) => item.id !== id));
    setLastSyncedAt(new Date().toISOString());
  }, []);

  const createMockTest = useCallback(async (input: MockTestInput): Promise<MockTest> => {
    const res = await fetch("/api/admin/mock-tests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.test) {
      throw new Error(data.error || "Failed to create mock test.");
    }
    setTestsList((prev) => [data.test, ...prev]);
    setTestsLastSyncedAt(new Date().toISOString());
    return data.test;
  }, []);

  const updateMockTest = useCallback(
    async (dbId: number, input: Partial<MockTestInput>): Promise<MockTest> => {
      const res = await fetch(`/api/admin/mock-tests/${dbId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.test) {
        throw new Error(data.error || "Failed to update mock test.");
      }
      setTestsList((prev) =>
        prev.map((item) => (item.dbId === dbId ? data.test : item))
      );
      setTestsLastSyncedAt(new Date().toISOString());
      return data.test;
    },
    []
  );

  const deleteMockTest = useCallback(async (dbId: number): Promise<void> => {
    const res = await fetch(`/api/admin/mock-tests/${dbId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to delete mock test.");
    }
    setTestsList((prev) => prev.filter((item) => item.dbId !== dbId));
    setTestsLastSyncedAt(new Date().toISOString());
  }, []);

  const activeSection: AdminNavSection = pathname?.includes("/exam-categories")
    ? "exam-categories"
    : pathname?.includes("/mock-tests")
      ? "mock-tests"
      : dashboardTab === "mock-tests" || dashboardTab === "exam-categories"
        ? "overview"
        : dashboardTab;

  const setActiveSection = useCallback(
    (section: AdminNavSection) => {
      if (section === "exam-categories") {
        if (!pathname?.includes("/exam-categories")) {
          router.push("/admin/dashboard/exam-categories");
        }
      } else if (section === "mock-tests") {
        if (!pathname?.includes("/mock-tests")) {
          router.push("/admin/dashboard/mock-tests");
        }
      } else {
        setDashboardTab(section);
        if (pathname?.includes("/mock-tests") || pathname?.includes("/exam-categories")) {
          router.push("/admin/dashboard");
        }
      }
    },
    [pathname, router]
  );

  return (
    <AdminContext.Provider
      value={{
        activeSection,
        setActiveSection,
        testsList,
        testsLoading,
        testsError,
        testsLastSyncedAt,
        totalTestsCount: testsList.length,
        refreshMockTests,
        createMockTest,
        updateMockTest,
        deleteMockTest,
        examCategories,
        categoriesLoading,
        categoriesError,
        totalDbStudents,
        lastSyncedAt,
        refreshExamCategories,
        createExamCategory,
        updateExamCategory,
        deleteExamCategory,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error("useAdmin must be used within an AdminProvider");
  }
  return context;
}
