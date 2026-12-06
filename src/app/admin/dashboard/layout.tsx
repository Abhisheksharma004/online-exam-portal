"use client";

import React, { useState } from "react";
import AdminHeader from "@/components/AdminHeader";
import AdminSidebar from "@/components/AdminSidebar";
import { AdminProvider, useAdmin } from "@/context/AdminContext";
import { toast } from "@/components/ToastProvider";

function AdminLayoutContent({ children }: { children: React.ReactNode }) {
  const { adminUser } = useAdmin();

  // Shared Sidebar States (Preserved across page navigation)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Handle Logout
  const handleLogout = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // fallback
    }
    try {
      localStorage.removeItem("yet_admin_logged_in");
      localStorage.removeItem("yet_admin_user");
      localStorage.removeItem("yet_admin_email");
    } catch {
      // fallback
    }
    toast.info("Logged out of Admin Portal.");
    window.location.replace("/admin");
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-gray-900 selection:bg-red-100 selection:text-red-700">
      {/* 1. Permanent Admin Header (Persists across all admin pages without reloading) */}
      <AdminHeader
        adminUser={
          adminUser || {
            name: "Admin Console",
            email: "",
            role: "admin",
            dataScope: "all",
          }
        }
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        onLogout={handleLogout}
      />

      {/* 2. Permanent Admin Body */}
      <div className="flex-1 flex w-full">
        {/* Permanent Admin Sidebar (Persists across all admin pages without remounting) */}
        <AdminSidebar
          isSidebarOpen={isSidebarOpen}
          setIsSidebarOpen={setIsSidebarOpen}
          isCollapsed={isCollapsed}
          onLogout={handleLogout}
        />

        {/* 3. Page Content Area (Only this updates when switching pages) */}
        <main className="flex-1 min-w-0 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}

export default function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminProvider>
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </AdminProvider>
  );
}
