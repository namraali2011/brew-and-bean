import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

import { requireSuperAdmin } from "@/lib/permissions";
import StaffManager from "@/components/admin/staff-manager";

export const metadata: Metadata = {
  title: "Staff & Roles | Brew & Bean Admin",
  description:
    "Manage Brew & Bean staff accounts, roles and permissions.",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  // Verify Super Admin permission on the server.
  await requireSuperAdmin();

  return (
    <div className="space-y-7">
      {/* Back navigation */}
      <Link
        href="/admin"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#a66a42] transition hover:text-[#321e18]"
      >
        <ArrowLeft size={17} />
        Back to Dashboard
      </Link>

      {/* Security information */}
      <div className="flex items-start gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="shrink-0 rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
          <ShieldCheck size={23} />
        </div>

        <div>
          <h2 className="font-bold text-[#321e18]">
            Protected Staff Administration
          </h2>

          <p className="mt-2 text-sm leading-6 text-stone-600">
            Only the Super Admin can create staff accounts,
            assign roles and manage permissions. Employees
            use the separate staff login page and receive
            access according to their assigned permissions.
          </p>
        </div>
      </div>

      {/* Staff and Role Management */}
      <StaffManager />
    </div>
  );
}