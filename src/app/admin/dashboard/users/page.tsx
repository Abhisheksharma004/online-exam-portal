"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import AdminActionButtons from "@/components/AdminActionButtons";
import AdminAccessDenied from "@/components/AdminAccessDenied";
import { toast } from "@/components/ToastProvider";
import { useAdmin } from "@/context/AdminContext";
import {
  ADMIN_ROLE_OPTIONS,
  AdminDataScope,
  AdminRole,
  canManageUsers,
  DATA_SCOPE_OPTIONS,
  getAdminRoleMeta,
  getDataScopeMeta,
} from "@/lib/adminRbac";

interface PortalAdminUser {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  dataScope: AdminDataScope;
  isSelf: boolean;
  createdAt: string;
  updatedAt: string;
}

const ROLE_OPTIONS = ADMIN_ROLE_OPTIONS;
const getRoleMeta = getAdminRoleMeta;

export default function AdminUsersPage() {
  const { adminUser, adminAuthReady } = useAdmin();
  const hasAccess = adminAuthReady && canManageUsers(adminUser?.role);

  const [users, setUsers] = useState<PortalAdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | AdminRole>("ALL");

  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createRole, setCreateRole] = useState<AdminRole>("admin");
  const [createDataScope, setCreateDataScope] = useState<AdminDataScope>("all");
  const [createPassword, setCreatePassword] = useState("");

  // Edit Modal
  const [editingUser, setEditingUser] = useState<{
    user: PortalAdminUser;
    password: string;
  } | null>(null);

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

  useEffect(() => {
    if (!hasAccess) return;
    const timer = setTimeout(() => {
      void fetchUsers(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [hasAccess, fetchUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
      const matchesQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [users, searchQuery, roleFilter]);

  const superAdminCount = users.filter((u) => u.role === "super_admin").length;
  const standardAdminCount = users.filter((u) => u.role === "admin").length;
  const teacherCount = users.filter((u) => u.role === "teacher").length;
  const selfUser = users.find((u) => u.isSelf);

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
      setCreatePassword("");
      await fetchUsers(true);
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
          password: password.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update user.");
      }

      toast.success(data.message || "User updated.");
      setEditingUser(null);
      await fetchUsers(true);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update user.");
    } finally {
      setIsSaving(false);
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
      await fetchUsers(true);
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
    const headers = ["ID", "Name", "Email", "Role", "Data Scope", "Created Date", "Updated Date"];
    const rows = filteredUsers.map((u) =>
      [
        csvCell(`#ADM-${u.id}`),
        csvCell(u.name),
        csvCell(u.email),
        csvCell(getRoleMeta(u.role).label),
        csvCell(getDataScopeMeta(u.dataScope, u.role).shortLabel),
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

  if (adminAuthReady && !canManageUsers(adminUser?.role)) {
    return (
      <AdminAccessDenied
        title="Super Admin Access Required"
        message="Only Super Admins can view, create, edit, or assign permissions for console user accounts."
      />
    );
  }

  return (
    <div className="p-5 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Admin Users
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, edit, assign roles, and manage admin console accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void fetchUsers(false)}
            disabled={loading}
            title="Refresh Users"
            aria-label="Refresh Users"
            className="p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer disabled:opacity-50"
          >
            <svg
              className={`w-4 h-4 ${loading ? "animate-spin text-red-600" : ""}`}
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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            <span>Add User</span>
          </button>
        </div>
      </div>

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
          <div className="text-[11px] text-emerald-600 font-bold mt-1">Console accounts</div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="text-slate-500 text-xs font-bold">Super Admins</div>
          <div className="text-2xl font-black text-red-600 mt-2">
            {loading && users.length === 0 ? "..." : superAdminCount}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">Full console access</div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="text-slate-500 text-xs font-bold">Admins</div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            {loading && users.length === 0 ? "..." : standardAdminCount}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">Operator accounts</div>
        </div>

        <div className="bg-white rounded-lg p-4 sm:p-5 border border-slate-200 shadow-2xs hover:border-red-200 transition">
          <div className="text-slate-500 text-xs font-bold">Teachers</div>
          <div className="text-2xl font-black text-blue-600 mt-2">
            {loading && users.length === 0 ? "..." : teacherCount}
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-1">Faculty accounts</div>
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
        <div className="relative sm:col-span-8">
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

        <div className="sm:col-span-4">
          <select
            value={roleFilter}
            onChange={(e) =>
              setRoleFilter(e.target.value as "ALL" | AdminRole)
            }
            className="w-full bg-slate-50 text-slate-700 text-xs font-bold py-1.5 px-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500 cursor-pointer"
          >
            <option value="ALL">All Roles</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label} Only
              </option>
            ))}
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
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getRoleMeta(u.role).badgeClass}`}
                    >
                      {getRoleMeta(u.role).label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getDataScopeMeta(u.dataScope, u.role).badgeClass}`}
                    >
                      {getDataScopeMeta(u.dataScope, u.role).shortLabel}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                  <span>Created {formatDate(u.createdAt)}</span>
                  <AdminActionButtons
                    onEdit={() => setEditingUser({ user: { ...u }, password: "" })}
                    onDelete={u.isSelf ? undefined : () => void handleDeleteUser(u)}
                    isDeleting={deletingId === u.id}
                    itemLabel={u.name}
                  />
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
                <th className="py-2.5 px-3 whitespace-nowrap">Name</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Email</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Role</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Data Scope</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Created</th>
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
                  <tr key={u.id} className="hover:bg-red-50/20 transition">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-400 whitespace-nowrap">
                      #ADM-{u.id}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                      {u.name}
                      {u.isSelf && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                          Active Session
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{u.email}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getRoleMeta(u.role).badgeClass}`}
                      >
                        {getRoleMeta(u.role).label}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded border font-bold text-[10px] uppercase ${getDataScopeMeta(u.dataScope, u.role).badgeClass}`}
                      >
                        {getDataScopeMeta(u.dataScope, u.role).shortLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDate(u.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                      {formatDate(u.updatedAt)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <AdminActionButtons
                        onEdit={() => setEditingUser({ user: { ...u }, password: "" })}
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

      {/* CREATE USER MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateUser(e)}
            className="bg-white rounded-lg max-w-md w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs"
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
                  placeholder="admin@example.com"
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Role</label>
                <select
                  value={createRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as AdminRole;
                    setCreateRole(nextRole);
                    if (nextRole === "super_admin") {
                      setCreateDataScope("all");
                    }
                  }}
                  className="w-full p-2.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500"
                >
                  {ROLE_OPTIONS.map((r) => (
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
                <p className="text-[11px] text-slate-400 mt-1">
                  {createRole === "super_admin"
                    ? "Super Admin always has Full Data access across all records."
                    : "Choose whether this user sees all platform data or only records they created."}
                </p>
              </div>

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
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="bg-white rounded-lg max-w-md w-full p-5 sm:p-6 shadow-xl border border-red-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 text-xs"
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
                        dataScope: nextRole === "super_admin" ? "all" : editingUser.user.dataScope,
                      },
                    });
                  }}
                  className="w-full p-2.5 rounded-md border border-slate-200 bg-white focus:outline-none focus:border-red-500 disabled:bg-slate-50 disabled:text-slate-500"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Data Access Scope</label>
                <select
                  value={editingUser.user.role === "super_admin" ? "all" : editingUser.user.dataScope}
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
                <p className="text-[11px] text-slate-400 mt-1">
                  {editingUser.user.role === "super_admin"
                    ? "Super Admin always has Full Data access."
                    : "Control whether this user sees full data or only their own created records."}
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  New Password (leave blank to keep current)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editingUser.password}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, password: e.target.value })
                  }
                  placeholder="Optional new password"
                  className="w-full p-2.5 rounded-md border border-slate-200 focus:outline-none focus:border-red-500"
                />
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
