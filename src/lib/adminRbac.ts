export type AdminRole = "super_admin" | "admin" | "teacher";
export type AdminDataScope = "all" | "own";

export type AdminNavSection =
  | "overview"
  | "exam-categories"
  | "mock-tests"
  | "questions"
  | "aspirants"
  | "results"
  | "users";

export interface AdminEffectivePermissions {
  canManageCategories: boolean;
  canDeleteMockTests: boolean;
  canDeleteQuestions: boolean;
  canViewAspirants: boolean;
  canDeleteAttempts: boolean;
}

export interface AdminUserMeta {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  dataScope: AdminDataScope;
  isActive: boolean;
  permissions: AdminEffectivePermissions;
}

export const PERMISSION_TOGGLE_OPTIONS: Array<{
  key: keyof AdminEffectivePermissions;
  label: string;
  description: string;
}> = [
  {
    key: "canManageCategories",
    label: "Manage Exam Categories",
    description: "View, create, edit, and delete exam categories",
  },
  {
    key: "canViewAspirants",
    label: "View Aspirants Directory",
    description: "Browse student enrollments and profiles",
  },
  {
    key: "canDeleteMockTests",
    label: "Delete Mock Tests",
    description: "Allow deleting existing mock test series",
  },
  {
    key: "canDeleteQuestions",
    label: "Delete Questions",
    description: "Allow deleting single or bulk questions",
  },
  {
    key: "canDeleteAttempts",
    label: "Delete Exam Results",
    description: "Allow deleting submitted student attempts",
  },
];

export const ADMIN_ROLE_OPTIONS: Array<{
  value: AdminRole;
  label: string;
  badgeClass: string;
}> = [
  {
    value: "super_admin",
    label: "Super Admin",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  {
    value: "admin",
    label: "Admin",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  {
    value: "teacher",
    label: "Teacher",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
];

export const DATA_SCOPE_OPTIONS: Array<{
  value: AdminDataScope;
  label: string;
  shortLabel: string;
  badgeClass: string;
}> = [
  {
    value: "all",
    label: "Full Data (All Records)",
    shortLabel: "Full Data",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    value: "own",
    label: "Own Data Only (Created by User)",
    shortLabel: "Own Data",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
];

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<AdminRole, AdminEffectivePermissions> = {
  super_admin: {
    canManageCategories: true,
    canDeleteMockTests: true,
    canDeleteQuestions: true,
    canViewAspirants: true,
    canDeleteAttempts: true,
  },
  admin: {
    canManageCategories: true,
    canDeleteMockTests: true,
    canDeleteQuestions: true,
    canViewAspirants: true,
    canDeleteAttempts: true,
  },
  teacher: {
    canManageCategories: false,
    canDeleteMockTests: false,
    canDeleteQuestions: true,
    canViewAspirants: false,
    canDeleteAttempts: false,
  },
};

export function normalizeAdminRole(role: unknown): AdminRole {
  const raw = typeof role === "string" ? role.trim().toLowerCase() : "";
  if (raw === "super_admin" || raw === "super admin") return "super_admin";
  if (raw === "teacher") return "teacher";
  return "admin";
}

export function normalizeDataScope(scope: unknown, role: AdminRole): AdminDataScope {
  if (role === "super_admin") return "all";
  const raw = typeof scope === "string" ? scope.trim().toLowerCase() : "";
  return raw === "own" ? "own" : "all";
}

export function getDefaultPermissions(role: AdminRole): AdminEffectivePermissions {
  return { ...DEFAULT_PERMISSIONS_BY_ROLE[role] };
}

export function resolveEffectivePermissions(
  role: AdminRole,
  rawOverrides?: unknown
): AdminEffectivePermissions {
  const defaults = getDefaultPermissions(role);
  if (role === "super_admin") {
    return defaults;
  }

  let parsed: Record<string, unknown> | null = null;
  if (typeof rawOverrides === "string" && rawOverrides.trim()) {
    try {
      const candidate = JSON.parse(rawOverrides) as unknown;
      if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }
  } else if (rawOverrides && typeof rawOverrides === "object" && !Array.isArray(rawOverrides)) {
    parsed = rawOverrides as Record<string, unknown>;
  }

  if (!parsed) return defaults;

  return {
    canManageCategories:
      typeof parsed.canManageCategories === "boolean"
        ? parsed.canManageCategories
        : defaults.canManageCategories,
    canDeleteMockTests:
      typeof parsed.canDeleteMockTests === "boolean"
        ? parsed.canDeleteMockTests
        : defaults.canDeleteMockTests,
    canDeleteQuestions:
      typeof parsed.canDeleteQuestions === "boolean"
        ? parsed.canDeleteQuestions
        : defaults.canDeleteQuestions,
    canViewAspirants:
      typeof parsed.canViewAspirants === "boolean"
        ? parsed.canViewAspirants
        : defaults.canViewAspirants,
    canDeleteAttempts:
      typeof parsed.canDeleteAttempts === "boolean"
        ? parsed.canDeleteAttempts
        : defaults.canDeleteAttempts,
  };
}

export function canAccessAdminSection(
  role: AdminRole | string | undefined,
  section: AdminNavSection,
  permissions?: AdminEffectivePermissions
): boolean {
  const normalized = normalizeAdminRole(role);
  const perms = permissions ?? getDefaultPermissions(normalized);
  switch (section) {
    case "users":
      return normalized === "super_admin";
    case "exam-categories":
      return normalized === "super_admin" || perms.canManageCategories;
    case "aspirants":
      return normalized === "super_admin" || perms.canViewAspirants;
    case "overview":
    case "mock-tests":
    case "questions":
    case "results":
      return true;
    default:
      return false;
  }
}

export function canManageUsers(role: AdminRole | string | undefined): boolean {
  return normalizeAdminRole(role) === "super_admin";
}

export function canManageCategories(
  role: AdminRole | string | undefined,
  permissions?: AdminEffectivePermissions
): boolean {
  const normalized = normalizeAdminRole(role);
  if (normalized === "super_admin") return true;
  return (permissions ?? getDefaultPermissions(normalized)).canManageCategories;
}

export function canManageEnrollments(
  role: AdminRole | string | undefined,
  permissions?: AdminEffectivePermissions
): boolean {
  const normalized = normalizeAdminRole(role);
  if (normalized === "super_admin") return true;
  return (permissions ?? getDefaultPermissions(normalized)).canViewAspirants;
}

export function canDeleteMockTests(
  role: AdminRole | string | undefined,
  permissions?: AdminEffectivePermissions
): boolean {
  const normalized = normalizeAdminRole(role);
  if (normalized === "super_admin") return true;
  return (permissions ?? getDefaultPermissions(normalized)).canDeleteMockTests;
}

export function canDeleteQuestions(
  role: AdminRole | string | undefined,
  permissions?: AdminEffectivePermissions
): boolean {
  const normalized = normalizeAdminRole(role);
  if (normalized === "super_admin") return true;
  return (permissions ?? getDefaultPermissions(normalized)).canDeleteQuestions;
}

export function canDeleteAttempts(
  role: AdminRole | string | undefined,
  permissions?: AdminEffectivePermissions
): boolean {
  const normalized = normalizeAdminRole(role);
  if (normalized === "super_admin") return true;
  return (permissions ?? getDefaultPermissions(normalized)).canDeleteAttempts;
}

export function isFullDataAccess(user: {
  role: AdminRole | string;
  dataScope?: AdminDataScope | string;
}): boolean {
  const role = normalizeAdminRole(user.role);
  if (role === "super_admin") return true;
  return normalizeDataScope(user.dataScope, role) === "all";
}

export function getAdminRoleMeta(role: unknown) {
  const normalized = normalizeAdminRole(role);
  return ADMIN_ROLE_OPTIONS.find((r) => r.value === normalized) || ADMIN_ROLE_OPTIONS[1];
}

export function getDataScopeMeta(scope: unknown, role: AdminRole = "admin") {
  const normalized = normalizeDataScope(scope, role);
  return DATA_SCOPE_OPTIONS.find((s) => s.value === normalized) || DATA_SCOPE_OPTIONS[0];
}
