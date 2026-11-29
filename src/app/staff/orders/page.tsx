import { requireStaff } from "@/lib/permissions";

export default async function StaffOrdersPage() {
  const { user } = await requireStaff();

  return (
    <main className="p-8">
      <h1 className="text-3xl font-bold">
        Staff Order Management
      </h1>
      <p>Welcome, {user.name}</p>
    </main>
  );
}