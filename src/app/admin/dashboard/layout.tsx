"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import AdminHeader from "@/components/AdminHeader";
import AdminSidebar from "@/components/AdminSidebar";
import { AdminProvider } from "@/context/AdminContext";
import { toast } from "@/components/ToastProvider";

function AdminLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  // Shared Admin Profile
  const [adminUser, setAdminUser] = useState({
    name: "Jyoti Infotech Admin",
    email: "jyotiinfotech.04@gmail.com",
    role: "Super Admin",
  });

  // Shared Sidebar States (Preserved across page navigation)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Authenticate Admin Session ONCE at layout level
  useEffect(() => {
    let isMounted = true;

    // Fast local restore
    const cachedTimer = setTimeout(() => {
      try {
        const cachedName = localStorage.getItem("yet_admin_user");
        const cachedEmail = localStorage.getItem("yet_admin_email");
        if (cachedName && isMounted) {
          setAdminUser((prev) => ({
            ...prev,
            name: cachedName,
            email: cachedEmail || prev.email,
          }));
        }
      } catch {
        // fallback
      }
    }, 0);

    // Verify session from server
    fetch("/api/admin/me")
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error("Unauthorized");
      })
      .then((data) => {
        if (data && data.authenticated && data.user) {
          if (isMounted) {
            setAdminUser({
              name: data.user.name || "Jyoti Infotech Admin",
              email: data.user.email || "jyotiinfotech.04@gmail.com",
              role:
                data.user.role === "super_admin"
                  ? "Super Admin"
                  : data.user.role === "teacher"
                    ? "Teacher"
                    : data.user.role === "admin"
                      ? "Admin"
                      : data.user.role,
            });
          }
        } else {
          throw new Error("Invalid admin session");
        }
      })
      .catch(() => {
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
      clearTimeout(cachedTimer);
    };
  }, [router]);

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
        adminUser={adminUser}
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
        <main className="flex-1 min-w-0 overflow-y-auto">
          {children}
        </main>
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
