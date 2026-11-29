import { redirect } from "next/navigation";
import RegisterForm from "@/components/auth/register-form";
import { getCurrentUser, getStaffAccess } from "@/lib/permissions";

export default async function RegisterPage() {
  const user = await getCurrentUser();

  if (user) {
    const staff = await getStaffAccess(user.id);

    if (staff?.isSuperAdmin) redirect("/admin");
    if (staff) redirect("/staff/orders");

    redirect("/");
  }

  return <RegisterForm />;
}