"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AdminAttemptRecord,
  MockTest,
  RegisteredStudentSummary,
  StudentEnrollmentGroup,
  TestSection,
} from "@/types/exam";
import {
  AdminDataScope,
  AdminEffectivePermissions,
  AdminNavSection,
  AdminRole,
  AdminUserMeta,
  canAccessAdminSection,
  canManageEnrollments,
  getDefaultPermissions,
  normalizeAdminRole,
  normalizeDataScope,
  resolveEffectivePermissions,
} from "@/lib/adminRbac";

export type {
  AdminNavSection,
  AdminRole,
  AdminDataScope,
  AdminEffectivePermissions,
  AdminUserMeta,
};

export interface UiQuestionItem {
  id: number;
  slotIndex?: number;
  categoryCode: string;
  mockTestId: number | string;
  mockTestTitle: string;
  sectionName: string;
  languages: string[];
  questionEn: string;
  questionHi: string;
  optionsEn: string[];
  optionsHi: string[];
  correctOption: number;
  marks: number;
  negativeMarks: number;
  explanation: string;
  createdByName?: string | null;
  createdByRole?: string | null;
}

export type UiQuestionInput = Omit<UiQuestionItem, "id">;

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
  displayCount?: string;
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
  adminUser: AdminUserMeta | null;
  adminAuthReady: boolean;
  canAccessSection: (section: AdminNavSection) => boolean;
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
  uiQuestions: UiQuestionItem[];
  questionsLoading: boolean;
  questionsError: string | null;
  refreshQuestions: (silent?: boolean) => Promise<void>;
  saveTestQuestionsBulk: (mockTestId: number | string, items: UiQuestionInput[]) => Promise<number>;
  deleteTestQuestionsBulk: (mockTestId: number | string) => Promise<void>;
  deleteUiQuestion: (id: number) => Promise<void>;
  studentEnrollments: StudentEnrollmentGroup[];
  registeredStudents: RegisteredStudentSummary[];
  totalEnrollmentRecords: number;
  enrollmentsLoading: boolean;
  enrollmentsError: string | null;
  refreshEnrollments: (silent?: boolean) => Promise<void>;
  removeEnrollment: (enrollmentId: number) => Promise<void>;
  adminAttempts: AdminAttemptRecord[];
  attemptsLoading: boolean;
  attemptsError: string | null;
  refreshAttempts: (silent?: boolean) => Promise<void>;
  deleteAttempt: (attemptId: number) => Promise<void>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [dashboardTab, setDashboardTab] = useState<AdminNavSection>("overview");
  const [adminUser, setAdminUser] = useState<AdminUserMeta | null>(null);
  const [adminAuthReady, setAdminAuthReady] = useState<boolean>(false);
  const adminRoleRef = useRef<AdminRole>("admin");
  const adminPermsRef = useRef<AdminEffectivePermissions>(getDefaultPermissions("admin"));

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

  // Real-time Questions State backed by MySQL (/api/admin/questions)
  const [uiQuestions, setUiQuestions] = useState<UiQuestionItem[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState<boolean>(true);
  const [questionsError, setQuestionsError] = useState<string | null>(null);

  // Real-time Student Enrollments & Attempts State (Synced from MySQL)
  const [studentEnrollments, setStudentEnrollments] = useState<StudentEnrollmentGroup[]>([]);
  const [registeredStudents, setRegisteredStudents] = useState<RegisteredStudentSummary[]>([]);
  const [totalEnrollmentRecords, setTotalEnrollmentRecords] = useState<number>(0);
  const [enrollmentsLoading, setEnrollmentsLoading] = useState<boolean>(true);
  const [enrollmentsError, setEnrollmentsError] = useState<string | null>(null);
  const [adminAttempts, setAdminAttempts] = useState<AdminAttemptRecord[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState<boolean>(true);
  const [attemptsError, setAttemptsError] = useState<string | null>(null);

  const refreshEnrollments = useCallback(async (silent = false) => {
    if (!silent) {
      setEnrollmentsLoading(true);
    }
    try {
      const res = await fetch("/api/admin/enrollments", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load student enrollments.");
      }
      setStudentEnrollments(
        Array.isArray(data.studentEnrollments) ? data.studentEnrollments : []
      );
      setRegisteredStudents(
        Array.isArray(data.registeredStudents) ? data.registeredStudents : []
      );
      setTotalEnrollmentRecords(
        typeof data.totalEnrollmentRecords === "number" ? data.totalEnrollmentRecords : 0
      );
      setEnrollmentsError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Database sync error";
      setEnrollmentsError(message);
    } finally {
      setEnrollmentsLoading(false);
    }
  }, []);

  const refreshAttempts = useCallback(async (silent = false) => {
    if (!silent) {
      setAttemptsLoading(true);
    }
    try {
      const res = await fetch("/api/admin/attempts", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load test attempts.");
      }
      setAdminAttempts(Array.isArray(data.attempts) ? data.attempts : []);
      setAttemptsError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Database sync error";
      setAttemptsError(message);
    } finally {
      setAttemptsLoading(false);
    }
  }, []);

  const deleteAttempt = useCallback(async (attemptId: number): Promise<void> => {
    const res = await fetch(`/api/admin/attempts?attemptId=${attemptId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to delete attempt.");
    }
    setAdminAttempts((prev) => prev.filter((a) => a.attemptId !== attemptId));
  }, []);

  const removeEnrollment = useCallback(
    async (enrollmentId: number): Promise<void> => {
      const res = await fetch(`/api/admin/enrollments?enrollmentId=${enrollmentId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to remove enrollment.");
      }
      setStudentEnrollments((prev) =>
        prev
          .map((group) => {
            const nextTests = group.tests.filter((t) => t.enrollmentId !== enrollmentId);
            return {
              ...group,
              tests: nextTests,
              totalEnrolled: nextTests.length,
            };
          })
          .filter((group) => group.tests.length > 0)
      );
      setTotalEnrollmentRecords((prev) => Math.max(0, prev - 1));
    },
    []
  );

  const refreshQuestions = useCallback(async (silent = false) => {
    if (!silent) {
      setQuestionsLoading(true);
    }
    try {
      const res = await fetch("/api/admin/questions", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load questions.");
      }
      setUiQuestions(Array.isArray(data.questions) ? data.questions : []);
      setQuestionsError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Database sync error";
      setQuestionsError(message);
    } finally {
      setQuestionsLoading(false);
    }
  }, []);

  const deleteUiQuestion = useCallback(async (id: number): Promise<void> => {
    const res = await fetch(`/api/admin/questions/${id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to delete question from database.");
    }
    setUiQuestions((prev) => prev.filter((q) => q.id !== id));
  }, []);

  const deleteTestQuestionsBulk = useCallback(async (mockTestId: number | string): Promise<void> => {
    const numericTestId = Number(mockTestId);
    const res = await fetch(`/api/admin/questions?mockTestId=${numericTestId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to delete questions for mock test.");
    }
    setUiQuestions((prev) => prev.filter((q) => String(q.mockTestId) !== String(mockTestId)));
  }, []);

  const saveTestQuestionsBulk = useCallback(
    async (mockTestId: number | string, items: UiQuestionInput[]): Promise<number> => {
      const numericTestId = Number(mockTestId);
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mockTestId: numericTestId,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save questions to database.");
      }

      const savedList: UiQuestionItem[] = Array.isArray(data.questions) ? data.questions : [];
      setUiQuestions((prev) => [
        ...savedList,
        ...prev.filter((q) => String(q.mockTestId) !== String(mockTestId)),
      ]);
      return typeof data.savedCount === "number" ? data.savedCount : savedList.length;
    },
    []
  );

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

  useEffect(() => {
    let isMounted = true;

    fetch("/api/admin/me", { cache: "no-store" })
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error("Unauthorized");
      })
      .then((data) => {
        if (data && data.authenticated && data.user && isMounted) {
          const role = normalizeAdminRole(data.user.role);
          const dataScope = normalizeDataScope(data.user.dataScope, role);
          const permissions = resolveEffectivePermissions(role, data.user.permissions);
          const isActive =
            data.user.isActive === undefined ? true : Boolean(data.user.isActive);
          adminRoleRef.current = role;
          adminPermsRef.current = permissions;
          setAdminUser({
            id: Number(data.user.id) || 0,
            name: String(data.user.name || "Jyoti Infotech Admin"),
            email: String(data.user.email || "jyotiinfotech.04@gmail.com"),
            role,
            dataScope,
            isActive,
            permissions,
          });
          setAdminAuthReady(true);
        } else {
          throw new Error("Invalid admin session");
        }
      })
      .catch(() => {
        if (!isMounted) return;
        try {
          localStorage.removeItem("yet_admin_logged_in");
          localStorage.removeItem("yet_admin_user");
          localStorage.removeItem("yet_admin_email");
        } catch {
          // fallback
        }
        router.replace("/admin");
      });

    return () => {
      isMounted = false;
    };
  }, [router]);

  // Initial DB sync + real-time polling every 10s & focus sync
  useEffect(() => {
    if (!adminAuthReady) return;
    const allowEnrollments = canManageEnrollments(
      adminRoleRef.current,
      adminPermsRef.current
    );

    const timer = setTimeout(() => {
      void refreshExamCategories(false);
      void refreshMockTests(false);
      void refreshQuestions(false);
      if (allowEnrollments) {
        void refreshEnrollments(false);
      } else {
        setEnrollmentsLoading(false);
      }
      void refreshAttempts(false);
    }, 0);

    const pollInterval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refreshExamCategories(true);
        void refreshMockTests(true);
        void refreshQuestions(true);
        if (canManageEnrollments(adminRoleRef.current, adminPermsRef.current)) {
          void refreshEnrollments(true);
        }
        void refreshAttempts(true);
      }
    }, 10000);

    const handleFocus = () => {
      void refreshExamCategories(true);
      void refreshMockTests(true);
      void refreshQuestions(true);
      if (canManageEnrollments(adminRoleRef.current, adminPermsRef.current)) {
        void refreshEnrollments(true);
      }
      void refreshAttempts(true);
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      clearTimeout(timer);
      clearInterval(pollInterval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [adminAuthReady, refreshExamCategories, refreshMockTests, refreshQuestions, refreshEnrollments, refreshAttempts]);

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
    setUiQuestions((prev) => prev.filter((q) => String(q.mockTestId) !== String(dbId)));
    setTestsLastSyncedAt(new Date().toISOString());
  }, []);

  const activeSection: AdminNavSection = pathname?.includes("/exam-categories")
    ? "exam-categories"
    : pathname?.includes("/mock-tests")
      ? "mock-tests"
      : pathname?.includes("/questions")
        ? "questions"
        : pathname?.includes("/users")
          ? "users"
          : pathname?.includes("/results")
            ? "results"
            : dashboardTab === "mock-tests" ||
                dashboardTab === "exam-categories" ||
                dashboardTab === "questions" ||
                dashboardTab === "users" ||
                dashboardTab === "results"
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
      } else if (section === "questions") {
        if (!pathname?.includes("/questions")) {
          router.push("/admin/dashboard/questions");
        }
      } else if (section === "users") {
        if (!pathname?.includes("/users")) {
          router.push("/admin/dashboard/users");
        }
      } else if (section === "results") {
        if (!pathname?.includes("/results")) {
          router.push("/admin/dashboard/results");
        }
      } else {
        setDashboardTab(section);
        if (
          pathname?.includes("/mock-tests") ||
          pathname?.includes("/exam-categories") ||
          pathname?.includes("/questions") ||
          pathname?.includes("/users") ||
          pathname?.includes("/results")
        ) {
          router.push("/admin/dashboard");
        }
      }
    },
    [pathname, router]
  );

  const canAccessSection = useCallback(
    (section: AdminNavSection) => {
      if (!adminUser) return false;
      return canAccessAdminSection(adminUser.role, section, adminUser.permissions);
    },
    [adminUser]
  );

  return (
    <AdminContext.Provider
      value={{
        adminUser,
        adminAuthReady,
        canAccessSection,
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
        uiQuestions,
        questionsLoading,
        questionsError,
        refreshQuestions,
        saveTestQuestionsBulk,
        deleteTestQuestionsBulk,
        deleteUiQuestion,
        studentEnrollments,
        registeredStudents,
        totalEnrollmentRecords,
        enrollmentsLoading,
        enrollmentsError,
        refreshEnrollments,
        removeEnrollment,
        adminAttempts,
        attemptsLoading,
        attemptsError,
        refreshAttempts,
        deleteAttempt,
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
