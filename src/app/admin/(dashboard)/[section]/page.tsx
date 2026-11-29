import Link from "next/link";
import { notFound } from "next/navigation";

import {
  ArrowLeft,
  ArrowRight,
  UtensilsCrossed,
  ClipboardList,
  UsersRound,
  Settings,
  ShieldCheck,
  Database,
  Construction,
} from "lucide-react";

import { requireSuperAdmin } from "@/lib/permissions";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{
    section: string;
  }>;
}

const sections = {
  menu: {
    title: "Menu Management",
    subtitle: "Manage your café menu",
    description:
      "Add, edit, and remove food and beverage items. Manage categories, prices, product images, and availability.",
    icon: UtensilsCrossed,
    features: [
      "Add and edit menu items",
      "Manage menu categories",
      "Update prices and descriptions",
      "Attach product images",
      "Control product availability",
    ],
  },

  orders: {
    title: "Order Management",
    subtitle: "Track customer orders",
    description:
      "Monitor incoming customer orders, review their details, and manage order confirmations, completions, and cancellations.",
    icon: ClipboardList,
    features: [
      "View incoming orders",
      "Confirm pending orders",
      "Mark orders as completed",
      "Cancel orders with a required reason",
      "View customer order history",
    ],
  },

  staff: {
    title: "Staff & Roles",
    subtitle: "Manage your café team",
    description:
      "Create staff accounts, assign permissions, manage roles, and control access to café management features.",
    icon: UsersRound,
    features: [
      "Create waiter and salesman accounts",
      "Create custom staff roles",
      "Assign role-based permissions",
      "Activate or deactivate staff accounts",
      "Restrict administrative access",
    ],
  },

  settings: {
    title: "Café Settings",
    subtitle: "Configure your business",
    description:
      "Manage café preferences, customer loyalty programmes, discounts, and other business settings.",
    icon: Settings,
    features: [
      "Update café information",
      "Manage customer loyalty offers",
      "Configure discount rules",
      "Manage business preferences",
      "Review account settings",
    ],
  },
} as const;

type SectionName = keyof typeof sections;

export default async function AdminSectionPage({
  params,
}: PageProps) {
  // Verify Super Admin permissions on the server.
  await requireSuperAdmin();

  const { section } = await params;

  // Only allow known sections.
  if (!Object.prototype.hasOwnProperty.call(sections, section)) {
    notFound();
  }

  const currentSection = sections[section as SectionName];
  const Icon = currentSection.icon;

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-stone-500">
        <Link
          href="/admin"
          className="transition hover:text-[#a66a42]"
        >
          Dashboard
        </Link>

        <ArrowRight size={15} />

        <span className="font-semibold text-[#321e18]">
          {currentSection.title}
        </span>
      </div>

      {/* Page Heading */}
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
            {currentSection.subtitle}
          </p>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#321e18] md:text-4xl">
            {currentSection.title}
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-7 text-stone-500">
            {currentSection.description}
          </p>
        </div>

        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-[#a66a42] shadow-sm">
          <Icon size={30} />
        </div>
      </div>

      {/* Development Information */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Section */}
        <section className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm lg:col-span-2">
          <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f8f4ed] text-[#a66a42]">
            <Construction size={28} />
          </div>

          <h2 className="text-2xl font-bold text-[#321e18]">
            Management Module
          </h2>

          <p className="mt-3 text-sm leading-7 text-stone-600">
            This section is ready for development. Its
            interface will be connected to NeonDB, and all
            management operations will be protected by
            server-side role-based authorization.
          </p>

          <div className="mt-8 rounded-xl border border-[#e7dac9] bg-[#f8f4ed] p-5">
            <div className="flex items-start gap-3">
              <Database
                size={22}
                className="mt-0.5 shrink-0 text-[#a66a42]"
              />

              <div>
                <h3 className="font-bold text-[#321e18]">
                  Database Integration
                </h3>

                <p className="mt-2 text-sm leading-6 text-stone-600">
                  This module will use the existing NeonDB
                  database. Changes will be saved permanently
                  and will remain after refreshing the website.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Overview */}
        <aside className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#321e18]">
            Planned Features
          </h2>

          <p className="mt-2 text-sm text-stone-500">
            Features we'll implement in this section.
          </p>

          <div className="mt-6 space-y-4">
            {currentSection.features.map((feature) => (
              <div
                key={feature}
                className="flex items-start gap-3"
              >
                <ShieldCheck
                  size={19}
                  className="mt-0.5 shrink-0 text-[#a66a42]"
                />

                <span className="text-sm leading-6 text-stone-700">
                  {feature}
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* Back Navigation */}
      <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-5">
        <div>
          <p className="font-semibold text-[#321e18]">
            Brew & Bean Administration
          </p>

          <p className="mt-1 text-xs text-stone-500">
            Protected Super Admin workspace
          </p>
        </div>

        <Link
          href="/admin"
          className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#503428]"
        >
          <ArrowLeft size={17} />
          <span className="hidden sm:inline">
            Dashboard
          </span>
        </Link>
      </div>
    </div>
  );
}