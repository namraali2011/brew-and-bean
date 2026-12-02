
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Coffee,
  LayoutDashboard,
  UtensilsCrossed,
  ClipboardList,
  CalendarCheck,
  UsersRound,
  ContactRound,
  Gift,
  Settings,
  ShieldCheck,
  X,
  ExternalLink,
} from "lucide-react";

import LogoutButton from "@/components/auth/logout-button";

interface AdminSidebarProps {
  open: boolean;
  onClose: () => void;
}

// ============================================
// ADMIN NAVIGATION
// ============================================

const navigation = [
  {
    label: "Dashboard",
    href: "/admin",
    icon: LayoutDashboard,
  },
  {
    label: "Menu Management",
    href: "/admin/menu",
    icon: UtensilsCrossed,
  },
  {
    label: "Orders",
    href: "/admin/orders",
    icon: ClipboardList,
  },
  {
    label: "Reservations",
    href: "/admin/reservations",
    icon: CalendarCheck,
  },
  {
    label: "Customers",
    href: "/admin/customers",
    icon: ContactRound,
  },
  {
    label: "Loyalty Programme",
    href: "/admin/loyalty",
    icon: Gift,
  },
  {
    label: "Staff & Roles",
    href: "/admin/staff",
    icon: UsersRound,
  },
  {
    label: "Settings",
    href: "/admin/settings",
    icon: Settings,
  },
];

// ============================================
// SUPER ADMIN SIDEBAR
// ============================================

export default function AdminSidebar({
  open,
  onClose,
}: AdminSidebarProps) {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile background overlay */}
      {open && (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-stone-200 bg-white shadow-xl transition-transform duration-300 lg:translate-x-0 lg:shadow-none ${
          open
            ? "translate-x-0"
            : "-translate-x-full"
        }`}
      >
        {/* Brand Logo */}
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-6">
          <Link
            href="/admin"
            onClick={onClose}
            className="flex items-center gap-3"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#321e18] text-white">
              <Coffee size={26} />
            </div>

            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-[#321e18]">
                Brew & Bean
              </h2>

              <p className="text-xs font-medium text-stone-500">
                Management Console
              </p>
            </div>
          </Link>

          {/* Close button on mobile */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden"
          >
            <X size={22} />
          </button>
        </div>

        {/* Navigation */}
        <nav
          className="flex-1 space-y-2 overflow-y-auto px-4 py-6"
          aria-label="Admin navigation"
        >
          <p className="mb-4 px-4 text-xs font-bold uppercase tracking-[0.18em] text-stone-400">
            Workspace
          </p>

          {navigation.map((item) => {
            const Icon = item.icon;

            const isActive =
              pathname === item.href ||
              (item.href !== "/admin" &&
                pathname.startsWith(
                  `${item.href}/`
                ));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={
                  isActive ? "page" : undefined
                }
                className={`flex items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-semibold transition-all duration-200 ${
                  isActive
                    ? "bg-[#321e18] text-white shadow-md"
                    : "text-stone-600 hover:bg-[#f8f4ed] hover:text-[#321e18]"
                }`}
              >
                <Icon
                  size={19}
                  aria-hidden="true"
                />

                <span className="flex-1">
                  {item.label}
                </span>

                {isActive && (
                  <span className="h-2 w-2 rounded-full bg-[#dca77b]" />
                )}
              </Link>
            );
          })}

          {/* Storefront Link */}
          <div className="mt-6 border-t border-stone-100 pt-5">
            <p className="mb-3 px-4 text-xs font-bold uppercase tracking-[0.18em] text-stone-400">
              Website
            </p>

            <Link
              href="/"
              onClick={onClose}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-semibold text-stone-600 transition hover:bg-[#f8f4ed] hover:text-[#321e18]"
            >
              <ExternalLink size={19} />

              <span>
                View Café Website
              </span>
            </Link>
          </div>
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-stone-200 bg-white p-4">

          {/* Administrator Role */}
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-[#f8f4ed] p-4">
            <div className="rounded-xl bg-[#e7dac9] p-2.5 text-[#321e18]">
              <ShieldCheck size={23} />
            </div>

            <div>
              <p className="text-sm font-bold text-[#321e18]">
                Super Admin
              </p>

              <p className="text-xs text-stone-500">
                Full Management Access
              </p>
            </div>
          </div>

          {/* Logout */}
          <LogoutButton />
        </div>
      </aside>
    </>
  );
}
