import { requireSuperAdmin } from "@/lib/permissions";
import StaffOrdersPage from "@/app/staff/orders/page";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  await requireSuperAdmin();

  return <StaffOrdersPage />;
}