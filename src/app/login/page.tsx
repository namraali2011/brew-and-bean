import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/login-form";
import { getCurrentUser, getStaffAccess } from "@/lib/permissions";

export default async function CustomerLoginPage() {
  const user = await getCurrentUser();

  if (user) {
    const staff = await getStaffAccess(user.id);

    if (staff?.isSuperAdmin) redirect("/admin");
    if (staff) redirect("/staff/orders");

    redirect("/");
  }

  return <LoginForm mode="customer" />;
}