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

export interface AdminUserMeta {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  dataScope: AdminDataScope;
}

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

export const ROLE_ALLOWED_SECTIONS: Record<AdminRole, AdminNavSection[]> = {
  super_admin: [
    "overview",
    "exam-categories",
    "mock-tests",
    "questions",
    "aspirants",
    "results",
    "users",
  ],
  admin: [
    "overview",
    "exam-categories",
    "mock-tests",
    "questions",
    "aspirants",
    "results",
  ],
  teacher: ["overview", "mock-tests", "questions", "results"],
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

export function canAccessAdminSection(
  role: AdminRole | string | undefined,
  section: AdminNavSection
): boolean {
  const normalized = normalizeAdminRole(role);
  return ROLE_ALLOWED_SECTIONS[normalized].includes(section);
}

export function canManageUsers(role: AdminRole | string | undefined): boolean {
  return normalizeAdminRole(role) === "super_admin";
}

export function canManageCategories(role: AdminRole | string | undefined): boolean {
  const normalized = normalizeAdminRole(role);
  return normalized === "super_admin" || normalized === "admin";
}

export function canManageEnrollments(role: AdminRole | string | undefined): boolean {
  const normalized = normalizeAdminRole(role);
  return normalized === "super_admin" || normalized === "admin";
}

export function canDeleteAttempts(role: AdminRole | string | undefined): boolean {
  const normalized = normalizeAdminRole(role);
  return normalized === "super_admin" || normalized === "admin";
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
