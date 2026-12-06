"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import AdminActionButtons from "@/components/AdminActionButtons";
import AdminAccessDenied from "@/components/AdminAccessDenied";
import { toast } from "@/components/ToastProvider";
import { useAdmin } from "@/context/AdminContext";
import {
  ADMIN_ROLE_OPTIONS,
  AdminDataScope,
  AdminEffectivePermissions,
  AdminRole,
  canManageUsers,
  DATA_SCOPE_OPTIONS,
  getAdminRoleMeta,
  getDataScopeMeta,
  getDefaultPermissions,
  PERMISSION_TOGGLE_OPTIONS,
} from "@/lib/adminRbac";

interface PortalAdminUser {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  dataScope: AdminDataScope;
  isActive: boolean;
  permissions: AdminEffectivePermissions;
  isSelf: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AuditLogEntry {
  id: number;
  adminId: number | null;
  adminName: string;
  adminEmail: string;
  adminRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  createdAt: string;
}

export default function AdminUsersPage() {
  const { adminUser, adminAuthReady } = useAdmin();
  const hasAccess = adminAuthReady && canManageUsers(adminUser?.role);

  const [activeTab, setActiveTab] = useState<"users" | "audit">("users");

  // Users state
  const [users, setUsers] = useState<PortalAdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | AdminRole>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "active" | "suspended">("ALL");

  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createRole, setCreateRole] = useState<AdminRole>("admin");
  const [createDataScope, setCreateDataScope] = useState<AdminDataScope>("all");
  const [createIsActive, setCreateIsActive] = useState(true);
  const [createPermissions, setCreatePermissions] = useState<AdminEffectivePermissions>(() =>
    getDefaultPermissions("admin")
  );
  const [createPassword, setCreatePassword] = useState("");

  // Edit Modal
  const [editingUser, setEditingUser] = useState<{
    user: PortalAdminUser;
    password: string;
  } | null>(null);

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState("");

  const fetchUsers = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load users.");
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAuditLogs = useCallback(async (silent = false) => {
    if (!silent) setAuditLoading(true);
    try {
      const res = await fetch("/api/admin/audit-logs", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load activity audit logs.");
      }
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
      setAuditError(null);
    } catch (err: unknown) {
      setAuditError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasAccess) return;
    const timer = setTimeout(() => {
      void fetchUsers(false);
      void fetchAuditLogs(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [hasAccess, fetchUsers, fetchAuditLogs]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "active" && u.isActive) ||
        (statusFilter === "suspended" && !u.isActive);
      const matchesQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q);
      return matchesRole && matchesStatus && matchesQuery;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.adminName.toLowerCase().includes(q) ||
        log.adminEmail.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const superAdminCount = users.filter((u) => u.role === "super_admin").length;
  const standardAdminCount = users.filter((u) => u.role === "admin").length;
  const teacherCount = users.filter((u) => u.role === "teacher").length;
  const suspendedCount = users.filter((u) => !u.isActive).length;
  const selfUser = users.find((u) => u.isSelf);

  const countPermissions = (perms: AdminEffectivePermissions) =>
    PERMISSION_TOGGLE_OPTIONS.filter((opt) => perms[opt.key]).length;

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: createName.trim(),
          email: createEmail.trim(),
          role: createRole,
          dataScope: createRole === "super_admin" ? "all" : createDataScope,
          isActive: createIsActive,
          permissions: createPermissions,
          password: createPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create user.");
      }

      toast.success(data.message || "User created successfully.");
      setCreateOpen(false);
      setCreateName("");
      setCreateEmail("");
      setCreateRole("admin");
      setCreateDataScope("all");
      setCreateIsActive(true);
      setCreatePermissions(getDefaultPermissions("admin"));
      setCreatePassword("");
      await Promise.all([fetchUsers(true), fetchAuditLogs(true)]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to create user.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setIsSaving(true);
    try {
      const { user, password } = editingUser;
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: user.id,
          name: user.name.trim(),
          email: user.email.trim(),
          role: user.role,
          dataScope: user.role === "super_admin" ? "all" : user.dataScope,
          isActive: user.isSelf ? true : user.isActive,
          permissions: user.permissions,
          password: password.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update user.");
      }

      toast.success(data.message || "User updated.");
      setEditingUser(null);
      await Promise.all([fetchUsers(true), fetchAuditLogs(true)]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update user.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleUserStatus = async (u: PortalAdminUser) => {
    if (u.isSelf) return;
    const nextActive = !u.isActive;
    const verb = nextActive ? "Activate" : "Suspend";
    if (!confirm(`${verb} account for "${u.name}"?`)) return;

    setTogglingId(u.id);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          dataScope: u.dataScope,
          isActive: nextActive,
          permissions: u.permissions,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update status.");
      }
      toast.success(`User "${u.name}" ${nextActive ? "activated" : "suspended"}.`);
      await Promise.all([fetchUsers(true), fetchAuditLogs(true)]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteUser = async (u: PortalAdminUser) => {
    if (!confirm(`Delete user "${u.name}"? This action cannot be undone.`)) return;
    setDeletingId(u.id);
    try {
      const res = await fetch(`/api/admin/users?id=${u.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete user.");
      }
      toast.success(data.message || "User deleted.");
      await Promise.all([fetchUsers(true), fetchAuditLogs(true)]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete user.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredUsers.length === 0) {
      toast.error("No users to export.");
      return;
    }
    const csvCell = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const headers = [
      "ID",
      "Name",
      "Email",
      "Role",
      "Data Scope",
      "Status",
      "Permissions Count",
      "Created Date",
      "Updated Date",
    ];
    const rows = filteredUsers.map((u) =>
      [
        csvCell(`#ADM-${u.id}`),
        csvCell(u.name),
        csvCell(u.email),
        csvCell(getAdminRoleMeta(u.role).label),
        csvCell(getDataScopeMeta(u.dataScope, u.role).shortLabel),
        csvCell(u.isActive ? "Active" : "Suspended"),
        csvCell(`${countPermissions(u.permissions)}/${PERMISSION_TOGGLE_OPTIONS.length}`),
        csvCell(new Date(u.createdAt).toLocaleDateString("en-IN")),
        csvCell(new Date(u.updatedAt).toLocaleDateString("en-IN")),
      ].join(",")
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `admin-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredUsers.length} user record(s).`);
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatDateTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (adminAuthReady && !canManageUsers(adminUser?.role)) {
    return (
      <AdminAccessDenied
        title="Super Admin Access Required"
        message="Only Super Admins can view, create, edit, suspend, or assign permissions for console user accounts."
      />
    );
  }

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Admin Users &amp; Security
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage roles, custom permissions, data access scopes, account status, and audit logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              activeTab === "users" ? void fetchUsers(false) : void fetchAuditLogs(false)
            }
            disabled={activeTab === "users" ? loading : auditLoading}
            title="Refresh"
            aria-label="Refresh"
            className="p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer disabled:opacity-50"
          >
            <svg
              className={`w-4 h-4 ${
                (activeTab === "users" ? loading : auditLoading) ? "animate-spin text-red-600" : ""
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>

          {activeTab === "users" && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition"
              >
                Export CSV
              </button>

              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="px-3.5 py-2 rounded-md bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    d="M12 4v16m8-8H4"
                  />
                </svg>
                <span>Add User</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
            activeTab === "users"
              ? "bg-red-600 text-white shadow-2xs"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          Console Users ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
            activeTab === "audit"
              ? "bg-red-600 text-white shadow-2xs"
              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          }`}
        >
          Activity Audit Logs ({auditLogs.length})
        </button>
      </div>

      {activeTab === "users" ? (
        <>
          {/* Error Banner */}
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs">
              <div className="text-red-700 font-semibold">{error}</div>
              <button
                type="button"
                onClick={() => void fetchUsers(false)}
                className="px-2.5 py-1 rounded bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
              <div className="text-slate-500 text-xs font-bold">Total Users</div>
              <div className="text-2xl font-black text-slate-900 mt-2">
                {loading && users.length === 0 ? "..." : users.length}
              </div>
              <div className="text-[11px] text-emerald-600 font-bold mt-1">
                {suspendedCount > 0 ? `${suspendedCount} suspended` : "All active"}
              </div>
            </div>

            <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
              <div className="text-slate-500 text-xs font-bold">Super Admins</div>
              <div className="text-2xl font-black text-red-600 mt-2">
                {loading && users.length === 0 ? "..." : superAdminCount}
              </div>
              <div className="text-[11px] text-slate-500 font-semibold mt-1">
                Full console access
              </div>
            </div>

            <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
              <div className="text-slate-500 text-xs font-bold">Admins</div>
              <div className="text-2xl font-black text-slate-900 mt-2">
                {loading && users.length === 0 ? "..." : standardAdminCount}
              </div>
              <div className="text-[11px] text-slate-500 font-semibold mt-1">
                Operator accounts
              </div>
            </div>

            <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
              <div className="text-slate-500 text-xs font-bold">Teachers</div>
              <div className="text-2xl font-black text-blue-600 mt-2">
                {loading && users.length === 0 ? "..." : teacherCount}
              </div>
              <div className="text-[11px] text-slate-500 font-semibold mt-1">
                Faculty accounts
              </div>
            </div>

            <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition col-span-2 sm:col-span-1">
              <div className="text-slate-500 text-xs font-bold">Active Session</div>
              <div className="text-sm font-black text-slate-900 mt-2.5 truncate">
                {selfUser ? selfUser.name : "..."}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1 truncate">
                {selfUser ? selfUser.email : "Verifying..."}
              </div>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="relative sm:col-span-6">
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user by name, email, or role..."
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear users search"
                  className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="sm:col-span-3">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as "ALL" | AdminRole)}
                className="w-full bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
              >
                <option value="ALL">All Roles</option>
                {ADMIN_ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label} Only
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | "active" | "suspended")
                }
                className="w-full bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
              >
                <option value="ALL">All Status</option>
                <option value="active">Active Only</option>
                <option value="suspended">Suspended Only</option>
              </select>
            </div>
          </div>

          {/* USERS TABLE & MOBILE CARDS */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
            {/* Mobile Cards */}
            <div className="sm:hidden divide-y divide-slate-100">
              {loading && users.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 font-bold">
                  Loading users...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No users match your filter.
                </div>
              ) : (
                filteredUsers.map((u) => (
                  <div key={`m-usr-${u.id}`} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {u.name} {u.isSelf && <span className="text-emerald-600">(You)</span>}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getAdminRoleMeta(u.role).badgeClass}`}
                        >
                          {getAdminRoleMeta(u.role).label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getDataScopeMeta(u.dataScope, u.role).badgeClass}`}
                        >
                          {getDataScopeMeta(u.dataScope, u.role).shortLabel}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded border font-bold text-[10px] ${
                            u.isActive
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          {u.isActive ? "Active" : "Suspended"}
                        </span>
                        <span>Created {formatDate(u.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!u.isSelf && (
                          <button
                            type="button"
                            disabled={togglingId === u.id}
                            onClick={() => void handleToggleUserStatus(u)}
                            className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer disabled:opacity-50 ${
                              u.isActive
                                ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {togglingId === u.id
                              ? "..."
                              : u.isActive
                                ? "Suspend"
                                : "Activate"}
                          </button>
                        )}
                        <AdminActionButtons
                          onEdit={() =>
                            setEditingUser({
                              user: { ...u, permissions: { ...u.permissions } },
                              password: "",
                            })
                          }
                          onDelete={u.isSelf ? undefined : () => void handleDeleteUser(u)}
                          isDeleting={deletingId === u.id}
                          itemLabel={u.name}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="py-2.5 px-3 whitespace-nowrap">ID</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Name &amp; Email</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Role</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Data Scope</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Permissions</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Updated</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && users.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500 font-bold">
                        Loading users...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No users match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr
                        key={u.id}
                        className={`transition ${
                          u.isActive ? "hover:bg-red-50/20" : "bg-slate-50/70 opacity-85"
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-400 whitespace-nowrap">
                          #ADM-{u.id}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900">
                            {u.name}
                            {u.isSelf && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                Active Session
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getAdminRoleMeta(u.role).badgeClass}`}
                          >
                            {getAdminRoleMeta(u.role).label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getDataScopeMeta(u.dataScope, u.role).badgeClass}`}
                          >
                            {getDataScopeMeta(u.dataScope, u.role).shortLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                            {u.role === "super_admin"
                              ? "All Access"
                              : `${countPermissions(u.permissions)}/${PERMISSION_TOGGLE_OPTIONS.length} Enabled`}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {u.isSelf ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                              Active
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={togglingId === u.id}
                              onClick={() => void handleToggleUserStatus(u)}
                              title={
                                u.isActive ? "Click to suspend account" : "Click to activate account"
                              }
                              className={`px-2 py-0.5 rounded border font-bold text-[10px] cursor-pointer transition disabled:opacity-50 ${
                                u.isActive
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200"
                                  : "bg-red-50 text-red-700 border-red-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200"
                              }`}
                            >
                              {togglingId === u.id
                                ? "Updating..."
                                : u.isActive
                                  ? "Active"
                                  : "Suspended"}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                          {formatDate(u.updatedAt)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <AdminActionButtons
                            onEdit={() =>
                              setEditingUser({
                                user: { ...u, permissions: { ...u.permissions } },
                                password: "",
                              })
                            }
                            onDelete={u.isSelf ? undefined : () => void handleDeleteUser(u)}
                            isDeleting={deletingId === u.id}
                            itemLabel={u.name}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* ACTIVITY AUDIT LOGS TAB */
        <div className="space-y-4">
          {auditError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs">
              <div className="text-red-700 font-semibold">{auditError}</div>
              <button
                type="button"
                onClick={() => void fetchAuditLogs(false)}
                className="px-2.5 py-1 rounded bg-red-600 text-white font-bold hover:bg-red-700 cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-3">
            <div className="relative flex-1">
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-2.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search logs by user, action (LOGIN, DELETE_MOCK_TEST...), or details..."
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-slate-200 focus:outline-none focus:border-red-500 font-medium"
              />
              {auditSearch && (
                <button
                  type="button"
                  onClick={() => setAuditSearch("")}
                  aria-label="Clear audit search"
                  className="absolute right-2.5 top-1.5 text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer px-1"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="py-2.5 px-3 whitespace-nowrap">Time</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Actor</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Action</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Entity</th>
                    <th className="py-2.5 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLoading && auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500 font-bold">
                        Loading audit logs...
                      </td>
                    </tr>
                  ) : filteredAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        No audit activity recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-2.5 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{log.adminName}</div>
                          <div className="text-[10px] text-slate-500">
                            {getAdminRoleMeta(log.adminRole).label} &bull; {log.adminEmail}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded border font-bold text-[10px] ${
                              log.action.startsWith("DELETE") || log.action.startsWith("CLEAR")
                                ? "bg-red-50 text-red-700 border-red-200"
                                : log.action.startsWith("CREATE")
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {log.entityType}
                          {log.entityId ? ` #${log.entityId}` : ""}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{log.details || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE USER MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={(e) => void handleCreateUser(e)}
            className="bg-white rounded-lg max-w-lg w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">Add New Admin User</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-400 hover:text-red-600 text-lg font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Role</label>
                  <select
                    value={createRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as AdminRole;
                      setCreateRole(nextRole);
                      setCreatePermissions(getDefaultPermissions(nextRole));
                      if (nextRole === "super_admin") {
                        setCreateDataScope("all");
                      }
                    }}
                    className="w-full p-2.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500"
                  >
                    {ADMIN_ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data Access Scope</label>
                  <select
                    value={createRole === "super_admin" ? "all" : createDataScope}
                    disabled={createRole === "super_admin"}
                    onChange={(e) => setCreateDataScope(e.target.value as AdminDataScope)}
                    className="w-full p-2.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {DATA_SCOPE_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Fine-Grained Custom Permissions */}
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-800 flex items-center justify-between">
                  <span>Custom Module &amp; Delete Permissions</span>
                  {createRole === "super_admin" && (
                    <span className="text-[10px] text-red-600 font-bold">
                      Locked for Super Admin
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERMISSION_TOGGLE_OPTIONS.map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-start gap-2 p-2 rounded bg-white border border-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={createRole === "super_admin"}
                        checked={
                          createRole === "super_admin" ? true : Boolean(createPermissions[opt.key])
                        }
                        onChange={(e) =>
                          setCreatePermissions((prev) => ({
                            ...prev,
                            [opt.key]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 accent-red-600"
                      />
                      <span className="leading-tight">
                        <span className="block font-bold text-slate-800">{opt.label}</span>
                        <span className="block text-[10px] text-slate-500">{opt.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                  />
                </div>
                <label className="flex items-center gap-2 p-2.5 rounded-md border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createIsActive}
                    onChange={(e) => setCreateIsActive(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span className="font-bold text-slate-700">Account Active (Can Login)</span>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-slate-600 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Creating..." : "Create User"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="bg-white rounded-lg max-w-lg w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">
                Edit User (#ADM-{editingUser.user.id})
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-red-600 text-lg font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editingUser.user.name}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        user: { ...editingUser.user, name: e.target.value },
                      })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={editingUser.user.email}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        user: { ...editingUser.user, email: e.target.value },
                      })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Role</label>
                  <select
                    value={editingUser.user.role}
                    disabled={editingUser.user.isSelf}
                    onChange={(e) => {
                      const nextRole = e.target.value as AdminRole;
                      setEditingUser({
                        ...editingUser,
                        user: {
                          ...editingUser.user,
                          role: nextRole,
                          dataScope:
                            nextRole === "super_admin" ? "all" : editingUser.user.dataScope,
                          permissions: getDefaultPermissions(nextRole),
                        },
                      });
                    }}
                    className="w-full p-2.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {ADMIN_ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data Access Scope</label>
                  <select
                    value={
                      editingUser.user.role === "super_admin" ? "all" : editingUser.user.dataScope
                    }
                    disabled={editingUser.user.role === "super_admin"}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        user: {
                          ...editingUser.user,
                          dataScope: e.target.value as AdminDataScope,
                        },
                      })
                    }
                    className="w-full p-2.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500 disabled:bg-slate-50 disabled:text-slate-500"
                  >
                    {DATA_SCOPE_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Custom Permissions */}
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-800 flex items-center justify-between">
                  <span>Custom Module &amp; Delete Permissions</span>
                  {editingUser.user.role === "super_admin" && (
                    <span className="text-[10px] text-red-600 font-bold">
                      Locked for Super Admin
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERMISSION_TOGGLE_OPTIONS.map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-start gap-2 p-2 rounded bg-white border border-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={editingUser.user.role === "super_admin"}
                        checked={
                          editingUser.user.role === "super_admin"
                            ? true
                            : Boolean(editingUser.user.permissions[opt.key])
                        }
                        onChange={(e) =>
                          setEditingUser({
                            ...editingUser,
                            user: {
                              ...editingUser.user,
                              permissions: {
                                ...editingUser.user.permissions,
                                [opt.key]: e.target.checked,
                              },
                            },
                          })
                        }
                        className="mt-0.5 accent-red-600"
                      />
                      <span className="leading-tight">
                        <span className="block font-bold text-slate-800">{opt.label}</span>
                        <span className="block text-[10px] text-slate-500">{opt.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    New Password (optional)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={editingUser.password}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, password: e.target.value })
                    }
                    placeholder="Leave blank to keep"
                    className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                  />
                </div>

                <label className="flex items-center gap-2 p-2.5 rounded-md border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={editingUser.user.isSelf}
                    checked={editingUser.user.isSelf ? true : editingUser.user.isActive}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        user: { ...editingUser.user, isActive: e.target.checked },
                      })
                    }
                    className="accent-emerald-600"
                  />
                  <span className="font-bold text-slate-700">Account Active (Can Login)</span>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-slate-600 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
