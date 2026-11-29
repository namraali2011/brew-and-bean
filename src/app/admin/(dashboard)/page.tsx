import Link from "next/link";

import {
  ShoppingBag,
  Clock3,
  CheckCircle2,
  Coffee,
  ArrowRight,
  ClipboardList,
  UsersRound,
  UtensilsCrossed,
  TrendingUp,
  CalendarDays,
  Settings,
} from "lucide-react";

import { sql } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/permissions";

export const dynamic = "force-dynamic";

interface DashboardStats {
  total_orders: number;
  pending_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  total_menu_items: number;
  total_customers: number;
  total_staff: number;
  total_revenue: number;
}

interface RecentOrder {
  id: string;
  customer_name: string;
  total: number;
  status: string;
  created_at: Date | string;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getStatusStyles(status: string): string {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-700";

    case "confirmed":
      return "bg-blue-100 text-blue-700";

    case "completed":
      return "bg-emerald-100 text-emerald-700";

    case "cancelled":
      return "bg-red-100 text-red-700";

    default:
      return "bg-stone-100 text-stone-700";
  }
}

export default async function AdminDashboardPage() {
  // Server-side authorization.
  // Only an active Super Admin may access this page.
  const { user } = await requireSuperAdmin();

  // Fetch live statistics and recent orders from NeonDB.
  const [statsResult, ordersResult] = await Promise.all([
    sql`
      SELECT
        (
          SELECT COUNT(*)::int
          FROM orders
        ) AS total_orders,

        (
          SELECT COUNT(*)::int
          FROM orders
          WHERE status = 'pending'
        ) AS pending_orders,

        (
          SELECT COUNT(*)::int
          FROM orders
          WHERE status = 'completed'
        ) AS completed_orders,

        (
          SELECT COUNT(*)::int
          FROM orders
          WHERE status = 'cancelled'
        ) AS cancelled_orders,

        (
          SELECT COUNT(*)::int
          FROM menu_items
        ) AS total_menu_items,

        (
          SELECT COUNT(*)::int
          FROM "user" u
          WHERE NOT EXISTS (
            SELECT 1
            FROM staff_members sm
            WHERE sm.user_id = u.id
          )
        ) AS total_customers,

        (
          SELECT COUNT(*)::int
          FROM staff_members
          WHERE is_active = true
        ) AS total_staff,

        (
          SELECT COALESCE(SUM(total), 0)
          FROM orders
          WHERE status = 'completed'
        ) AS total_revenue
    `,

    sql`
      SELECT
        o.id,
        COALESCE(u.name, 'Customer') AS customer_name,
        o.total,
        o.status,
        o.created_at
      FROM orders o
      LEFT JOIN "user" u
        ON u.id = o.user_id
      ORDER BY o.created_at DESC
      LIMIT 8
    `,
  ]);

  const stats = statsResult[0] as unknown as DashboardStats;

  const recentOrders =
    ordersResult as unknown as RecentOrder[];

  const summaryCards = [
    {
      title: "Total Orders",
      value: stats.total_orders,
      icon: ShoppingBag,
      iconBackground: "bg-blue-50",
      iconColor: "text-blue-600",
    },
    {
      title: "Pending Orders",
      value: stats.pending_orders,
      icon: Clock3,
      iconBackground: "bg-amber-50",
      iconColor: "text-amber-600",
    },
    {
      title: "Completed Orders",
      value: stats.completed_orders,
      icon: CheckCircle2,
      iconBackground: "bg-emerald-50",
      iconColor: "text-emerald-600",
    },
    {
      title: "Menu Items",
      value: stats.total_menu_items,
      icon: Coffee,
      iconBackground: "bg-orange-50",
      iconColor: "text-orange-600",
    },
  ];

  const quickActions = [
    {
      title: "Manage Menu",
      description:
        "Add, edit, delete and organise café menu items.",
      href: "/admin/menu",
      icon: UtensilsCrossed,
    },
    {
      title: "Manage Orders",
      description:
        "Review incoming orders and manage their status.",
      href: "/admin/orders",
      icon: ClipboardList,
    },
    {
      title: "Staff & Roles",
      description:
        "Create staff accounts and manage permissions.",
      href: "/admin/staff",
      icon: UsersRound,
    },
    {
      title: "Café Settings",
      description:
        "Manage café settings and future loyalty rewards.",
      href: "/admin/settings",
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Page Heading */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
            Management Overview
          </p>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#321e18] md:text-4xl">
            Dashboard
          </h1>

          <p className="mt-2 text-sm text-stone-500">
            Welcome back, {user.name}. Here's your café
            overview.
          </p>
        </div>

        <Link
          href="/admin/menu"
          className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#503428]"
        >
          <UtensilsCrossed size={18} />
          Manage Menu
        </Link>
      </div>

      {/* Statistics Cards */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:shadow-md"
            >
              <div className="mb-5 flex items-center justify-between">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl ${card.iconBackground} ${card.iconColor}`}
                >
                  <Icon size={23} />
                </div>

                <TrendingUp
                  size={17}
                  className="text-stone-300"
                />
              </div>

              <p className="text-sm font-medium text-stone-500">
                {card.title}
              </p>

              <p className="mt-2 text-3xl font-extrabold text-[#321e18]">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Revenue and Additional Statistics */}
      <div className="grid gap-5 md:grid-cols-3">
        <div className="rounded-2xl bg-[#321e18] p-6 text-white shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <p className="text-sm font-medium text-stone-300">
              Completed Order Revenue
            </p>

            <TrendingUp
              size={22}
              className="text-[#dca77b]"
            />
          </div>

          <p className="text-3xl font-extrabold">
            {formatCurrency(Number(stats.total_revenue))}
          </p>

          <p className="mt-3 text-xs text-stone-300">
            Total value of completed orders
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">
              Registered Customers
            </p>

            <UsersRound
              size={22}
              className="text-[#a66a42]"
            />
          </div>

          <p className="text-3xl font-extrabold text-[#321e18]">
            {stats.total_customers}
          </p>

          <p className="mt-3 text-xs text-stone-500">
            Accounts without staff assignments
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">
              Active Staff Members
            </p>

            <ShieldStaffIcon />
          </div>

          <p className="text-3xl font-extrabold text-[#321e18]">
            {stats.total_staff}
          </p>

          <p className="mt-3 text-xs text-stone-500">
            Active administrator and staff accounts
          </p>
        </div>
      </div>

      {/* Recent Orders and Quick Actions */}
      <div className="grid gap-6 xl:grid-cols-3">
        {/* Recent Orders */}
        <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm xl:col-span-2">
          <div className="flex items-center justify-between gap-4 border-b border-stone-100 p-6">
            <div>
              <h2 className="text-xl font-bold text-[#321e18]">
                Recent Orders
              </h2>

              <p className="mt-1 text-sm text-stone-500">
                Your latest customer orders
              </p>
            </div>

            <Link
              href="/admin/orders"
              className="flex items-center gap-1 text-sm font-semibold text-[#a66a42] hover:underline"
            >
              View All
              <ArrowRight size={16} />
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="mb-5 rounded-2xl bg-[#f8f4ed] p-5">
                <ClipboardList
                  size={38}
                  className="text-[#a66a42]"
                />
              </div>

              <h3 className="text-lg font-bold text-[#321e18]">
                No orders yet
              </h3>

              <p className="mt-2 max-w-sm text-sm leading-6 text-stone-500">
                Customer orders will appear here once
                the ordering system is enabled.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-stone-500">
                  <tr>
                    <th className="px-6 py-4 font-semibold">
                      Order
                    </th>

                    <th className="px-6 py-4 font-semibold">
                      Customer
                    </th>

                    <th className="px-6 py-4 font-semibold">
                      Amount
                    </th>

                    <th className="px-6 py-4 font-semibold">
                      Status
                    </th>

                    <th className="px-6 py-4 font-semibold">
                      Date
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {recentOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="border-t border-stone-100 transition hover:bg-stone-50"
                    >
                      <td className="px-6 py-4 font-semibold text-[#321e18]">
                        #{order.id.slice(0, 8)}
                      </td>

                      <td className="px-6 py-4 text-stone-700">
                        {order.customer_name}
                      </td>

                      <td className="px-6 py-4 font-semibold text-[#321e18]">
                        {formatCurrency(Number(order.total))}
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${getStatusStyles(
                            order.status
                          )}`}
                        >
                          {order.status}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-stone-500">
                        {formatDate(order.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Quick Actions */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-[#321e18]">
            Quick Actions
          </h2>

          <p className="mt-2 text-sm text-stone-500">
            Manage your café operations
          </p>

          <div className="mt-6 space-y-3">
            {quickActions.map((action) => {
              const Icon = action.icon;

              return (
                <Link
                  key={action.href}
                  href={action.href}
                  className="group flex items-start gap-3 rounded-xl border border-stone-200 p-4 transition hover:border-[#a66a42] hover:bg-[#f8f4ed]"
                >
                  <div className="rounded-lg bg-[#f8f4ed] p-2.5 text-[#a66a42] group-hover:bg-white">
                    <Icon size={19} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#321e18]">
                      {action.title}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-stone-500">
                      {action.description}
                    </p>
                  </div>

                  <ArrowRight
                    size={17}
                    className="mt-1 shrink-0 text-stone-400 transition group-hover:translate-x-1"
                  />
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      {/* Footer Information */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-6 py-5">
        <div className="flex items-center gap-3 text-sm text-stone-600">
          <CalendarDays
            size={19}
            className="text-[#a66a42]"
          />

          <span>
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
        </div>

        <p className="text-xs text-stone-500">
          Live data from NeonDB
        </p>
      </div>
    </div>
  );
}

function ShieldStaffIcon() {
  return (
    <UsersRound
      size={22}
      className="text-[#a66a42]"
    />
  );
}