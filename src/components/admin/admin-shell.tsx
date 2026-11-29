"use client";

import { useState, type ReactNode } from "react";
import { Menu, ShieldCheck, Coffee } from "lucide-react";
import AdminSidebar from "@/components/admin/admin-sidebar";

interface AdminShellProps {
  children: ReactNode;
  userName: string;
}

export default function AdminShell({
  children,
  userName,
}: AdminShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f8f4ed]">
      {/* Admin Sidebar */}
      <AdminSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Dashboard Area */}
      <div className="min-w-0 lg:pl-72">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-stone-200 bg-white px-5 shadow-sm md:px-8">
          {/* Left Header */}
          <div className="flex items-center gap-4">
            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin navigation"
              className="rounded-xl p-2 text-[#321e18] transition hover:bg-stone-100 lg:hidden"
            >
              <Menu size={24} />
            </button>

            <div>
              <h2 className="text-base font-bold text-[#321e18] md:text-lg">
                Café Administration
              </h2>

              <p className="text-xs text-stone-500">
                Brew & Bean Management System
              </p>
            </div>
          </div>

          {/* Right Header */}
          <div className="flex items-center gap-4">
            {/* Cafe Icon */}
            <div className="hidden rounded-xl bg-[#f8f4ed] p-2.5 text-[#a66a42] sm:flex">
              <Coffee size={20} />
            </div>

            {/* Administrator Information */}
            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="max-w-44 truncate text-sm font-semibold text-[#321e18]">
                  {userName}
                </p>

                <p className="text-xs text-stone-500">
                  Super Administrator
                </p>
              </div>

              {/* Admin Avatar */}
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d9c6b4] bg-[#e7dac9] text-[#321e18]">
                <ShieldCheck size={22} />
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main
          id="admin-main-content"
          className="mx-auto w-full max-w-7xl px-5 py-8 md:px-8"
        >
          {children}
        </main>

        {/* Footer */}
        <footer className="mx-auto max-w-7xl border-t border-stone-200 px-5 py-5 text-center text-xs text-stone-500 md:px-8">
          © {new Date().getFullYear()} Brew & Bean Café.
          All rights reserved.
        </footer>
      </div>
    </div>
  );
}