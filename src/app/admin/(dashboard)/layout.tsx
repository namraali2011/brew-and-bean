import type { ReactNode } from "react";
import { requireSuperAdmin } from "@/lib/permissions";
import AdminShell from "@/components/admin/admin-shell";

export const dynamic = "force-dynamic";

interface AdminDashboardLayoutProps {
  children: ReactNode;
}

export default async function AdminDashboardLayout({
  children,
}: AdminDashboardLayoutProps) {
  // Verify the authenticated user's Super Admin role.
  // Unauthorized users are redirected by requireSuperAdmin().
  const { user } = await requireSuperAdmin();

  // Render the dashboard only after authorization succeeds.
  return (
    <AdminShell userName={user.name}>
      {children}
    </AdminShell>
  );
}