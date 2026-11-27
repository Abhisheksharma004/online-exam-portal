"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { mockTestsData } from "@/data/mockTests";
import { MockTest } from "@/types/exam";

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

interface AdminContextType {
  activeSection: AdminNavSection;
  setActiveSection: (section: AdminNavSection) => void;
  testsList: MockTest[];
  updateTestsList: (updated: MockTest[]) => void;
  totalTestsCount: number;
  setTotalTestsCount: React.Dispatch<React.SetStateAction<number>>;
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
  const [testsList, setTestsList] = useState<MockTest[]>(mockTestsData);
  const [totalTestsCount, setTotalTestsCount] = useState<number>(mockTestsData.length);

  // Real-time Exam Categories state backed by MySQL (no hardcoded category rows)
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

  // Restore saved mock tests & run initial DB sync + real-time polling for exam categories
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const savedTests = localStorage.getItem("yet_admin_tests_list");
        if (savedTests) {
          const parsed = JSON.parse(savedTests);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setTestsList(parsed);
            setTotalTestsCount(parsed.length);
          }
        }
      } catch {
        // fallback
      }
      void refreshExamCategories(false);
    }, 0);

    // Real-time background polling every 10s while tab is active
    const pollInterval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refreshExamCategories(true);
      }
    }, 10000);

    const handleFocus = () => {
      void refreshExamCategories(true);
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      clearTimeout(timer);
      clearInterval(pollInterval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshExamCategories]);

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

  const updateTestsList = useCallback((updated: MockTest[]) => {
    setTestsList(updated);
    setTotalTestsCount(updated.length);
    try {
      localStorage.setItem("yet_admin_tests_list", JSON.stringify(updated));
    } catch {
      // safe fallback
    }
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
        updateTestsList,
        totalTestsCount,
        setTotalTestsCount,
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
