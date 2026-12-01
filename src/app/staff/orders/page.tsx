"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle, CalendarClock, CheckCheck, CheckCircle2, ChevronLeft,
  ChevronRight, ClipboardList, Clock3, Coffee, Filter, LayoutDashboard,
  Loader2, LogOut, LockKeyhole, Menu, RefreshCw, Search, ShieldCheck, ShoppingBag,
  Table2, UserRound, X, XCircle,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";

type OrderStatus = "pending" | "confirmed" | "completed" | "cancelled";
type TargetStatus = "confirmed" | "completed" | "cancelled";

type OrderItem = {
  id: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal?: number;
};

type Order = {
  id: string;
  user_id: string;
  status: OrderStatus;
  subtotal: number;
  discount_amount: number;
  total: number;
  created_at: string;
  updated_at: string;
  customer_name: string;
  customer_email: string;
  reservation_id: string | null;
  reservation_at: string | null;
  reservation_end_at: string | null;
  reservation_status: string | null;
  table_number: number | null;
  is_pre_order: boolean;
  items: OrderItem[];
};

type Permissions = {
  canView: boolean;
  canConfirm: boolean;
  canComplete: boolean;
  canCancel: boolean;
  canEditMenu: boolean;
  canManageStaff: boolean;
};

type OrdersResponse = {
  success: boolean;
  error?: string;
  orders?: Order[];
  statistics?: Record<OrderStatus | "total", number>;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  staff?: { name: string; role: string; permissions: Permissions };
  accountType?: "admin" | "staff";
};

const EMPTY_STATS: Record<OrderStatus | "total", number> = {
  total: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0,
};

const statuses: Array<{ value: "all" | OrderStatus; label: string }> = [
  { value: "all", label: "All orders" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

function money(paisa: number | string) {
  return `PKR ${(Number(paisa) / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}
function dateTimePKT(value: string) {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
}
function statusClass(status: OrderStatus) {
  switch (status) {
    case "pending": return "border-amber-200 bg-amber-50 text-amber-800";
    case "confirmed": return "border-blue-200 bg-blue-50 text-blue-800";
    case "completed": return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "cancelled": return "border-rose-200 bg-rose-50 text-rose-800";
  }
}
function getPreorderLabel(order: Order) {
  if (!order.reservation_id || !order.reservation_at) return null;
  if (order.is_pre_order) return "Advance pre-order";
  return "Table order";
}

// Completion eligibility mirrors the server-side reservation rule.
// The API remains the source of truth for permission and timing checks.
function completionRestriction(order: Order, now: number): string | null {
  if (!order.reservation_id) return null; // Legacy orders have no link.
  if (order.reservation_status !== "confirmed") {
    return order.reservation_status === "cancelled"
      ? "This table reservation was cancelled. Completion is blocked; review or cancel the order."
      : "The linked reservation is not confirmed. Completion is unavailable.";
  }
  if (!order.reservation_at) {
    return "Reservation booking time is unavailable. Completion is blocked.";
  }
  const startsAt = new Date(order.reservation_at).getTime();
  if (!Number.isFinite(startsAt)) {
    return "Reservation booking time is invalid. Completion is blocked.";
  }
  const allowedFrom = startsAt - 30 * 60 * 1000;
  if (now < allowedFrom) {
    return `Advance pre-order: completion opens ${dateTimePKT(new Date(allowedFrom).toISOString())} PKT (30 minutes before the reservation).`;
  }
  return null;
}

export default function StaffOrdersPage() {
  const router = useRouter();
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const [orders, setOrders] = useState<Order[]>([]);
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [staffName, setStaffName] = useState("Staff Member");
  const [staffRole, setStaffRole] = useState("Staff");
  const [statistics, setStatistics] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState<OrdersResponse["pagination"]>();
  const [status, setStatus] = useState<"all" | OrderStatus>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  // Keep disabled completion controls current while the dashboard is open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const loadOrders = useCallback(async (signal?: AbortSignal) => {
    const params = new URLSearchParams({ page: String(page), limit: "20", status });
    const response = await fetch(`/api/staff/orders?${params.toString()}`, {
      credentials: "same-origin", cache: "no-store", signal,
    });
    let data: OrdersResponse;
    try {
      data = (await response.json()) as OrdersResponse;
    } catch {
      throw new Error(`The server returned an invalid response (${response.status}).`);
    }
    if (response.status === 401) {
      router.replace(isAdmin ? "/admin/login" : "/staff/login");
      throw new Error("Your session has expired. Please sign in again.");
    }
    if (response.status === 403) throw new Error(data.error || "You do not have permission to view orders.");
    if (!response.ok || !data.success) throw new Error(data.error || "Unable to load orders.");
    if (signal?.aborted) return;
    setOrders(data.orders ?? []);
    setPermissions(data.staff?.permissions ?? null);
    setStaffName(data.staff?.name ?? "Staff Member");
    setStaffRole(data.staff?.role ?? "Staff");
    setStatistics(data.statistics ?? EMPTY_STATS);
    setPagination(data.pagination);
  }, [page, status, isAdmin, router]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void loadOrders(controller.signal)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load orders.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [loadOrders]);

  async function refresh() {
    if (loading || updatingId) return;
    setLoading(true);
    setError("");
    try { await loadOrders(); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to refresh orders."); }
    finally { setLoading(false); }
  }

  async function changeStatus(order: Order, target: TargetStatus, reason?: string) {
    if (updatingId) return;
    if (target === "completed") {
      const blocked = completionRestriction(order, Date.now());
      if (blocked) {
        setError(blocked);
        setSuccess("");
        return;
      }
    }
    setUpdatingId(order.id);
    setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/staff/orders/${order.id}/status`, {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: target, ...(reason ? { reason } : {}) }),
      });
      const data = (await response.json()) as { success?: boolean; error?: string; message?: string };
      if (!response.ok || !data.success) throw new Error(data.error || "Unable to update this order.");
      setSuccess(data.message ?? `Order marked as ${target}.`);
      setCancelTarget(null); setCancelReason("");
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this order.");
    } finally { setUpdatingId(null); }
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.replace("/staff/login");
      router.refresh();
    } catch {
      setError("Could not sign out. Please try again.");
      setSigningOut(false);
    }
  }

  const visibleOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((order) =>
      order.id.toLowerCase().includes(q) ||
      order.customer_name.toLowerCase().includes(q) ||
      order.customer_email.toLowerCase().includes(q) ||
      String(order.table_number ?? "").includes(q)
    );
  }, [orders, search]);
  const canCancelReason = cancelReason.trim().length >= 5 && cancelReason.trim().length <= 500;

  const main = (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Workspace header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.17em] text-[#a66a42]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#b97b52]" />
            Brew & Bean / {isAdmin ? "Administration" : "Staff Workspace"}
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[#321e18] sm:text-3xl">Order Management</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-500">Track guest orders, check reservation times, and update only the statuses permitted for your role.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading || !!updatingId}
          className="inline-flex items-center gap-2 rounded-xl border border-[#e5d8cb] bg-white px-4 py-2.5 text-sm font-bold text-[#54392b] shadow-sm transition hover:bg-[#f7efe6] disabled:opacity-50">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh Orders
        </button>
      </div>

      {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertCircle size={18} className="mt-0.5 shrink-0" /><span>{error}</span></div>}
      {success && <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 size={18} className="mt-0.5 shrink-0" /><span>{success}</span></div>}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {([
          { key: "total", title: "All Orders", icon: ShoppingBag, accent: "text-[#9f633d] bg-[#f7ece1]" },
          { key: "pending", title: "Pending", icon: Clock3, accent: "text-amber-700 bg-amber-50" },
          { key: "confirmed", title: "Confirmed", icon: CheckCircle2, accent: "text-blue-700 bg-blue-50" },
          { key: "completed", title: "Completed", icon: CheckCheck, accent: "text-emerald-700 bg-emerald-50" },
          { key: "cancelled", title: "Cancelled", icon: XCircle, accent: "text-rose-700 bg-rose-50" },
        ] as const).map(({ key, title, icon: Icon, accent }) => (
          <div key={key} className="rounded-2xl border border-[#eadfd3] bg-white p-4 shadow-[0_4px_18px_rgba(49,30,24,0.035)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-500">{title}</span>
              <span className={`rounded-xl p-2 ${accent}`}><Icon size={17} /></span>
            </div>
            <p className="mt-3 text-3xl font-black tabular-nums text-[#321e18]">{statistics[key]}</p>
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <section className="rounded-2xl border border-[#eadfd3] bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Filter size={17} className="mr-1 text-[#a66a42]" />
            {statuses.map((option) => (
              <button type="button" key={option.value} onClick={() => { setStatus(option.value); setPage(1); setSearch(""); }}
                aria-pressed={status === option.value}
                className={`rounded-full px-3.5 py-2 text-xs font-bold transition ${status === option.value ? "bg-[#321e18] text-white shadow-sm" : "bg-[#f8f4ed] text-[#795d4b] hover:bg-[#eee1d3]"}`}>
                {option.label}
              </button>
            ))}
          </div>
          <div className="relative w-full lg:w-72">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input type="search" aria-label="Search current orders page" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search current page..." className="w-full rounded-xl border border-[#e5d8cb] bg-[#fffdfa] py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#a66a42]" />
          </div>
        </div>
        <p className="mt-3 text-xs text-stone-400">Search matches the currently loaded page (up to 20 orders). Status filters work across all orders.</p>
      </section>

      {/* Orders */}
      <section className="overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-[#efe7de] px-5 py-5 sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold text-[#321e18]">Customer Orders</h2>
            <p className="mt-1 text-xs text-stone-500">{pagination?.total ?? 0} matching orders</p>
          </div>
          <span className="rounded-full bg-[#f8f4ed] px-3 py-1.5 text-xs font-bold text-[#805b42]">Page {page}</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 py-20 text-stone-500"><Loader2 size={22} className="animate-spin" />Loading orders...</div>
        ) : visibleOrders.length === 0 ? (
          <div className="px-5 py-20 text-center"><Coffee size={40} className="mx-auto text-[#cbb39e]" /><p className="mt-4 font-bold text-[#321e18]">No matching orders</p><p className="mt-1 text-sm text-stone-500">Try another status or search term.</p></div>
        ) : (
          <div className="space-y-4 bg-[#fdfbf8] p-4 sm:p-5">
            {visibleOrders.map((order) => (
              <article key={order.id} className="overflow-hidden rounded-2xl border border-[#e7dacf] bg-white shadow-[0_4px_18px_rgba(49,30,24,0.035)]">
                {/* Top strip */}
                <div className="flex flex-col gap-3 border-b border-[#f0e8df] px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f7eee5] text-[#99613e]"><UserRound size={20} /></div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-extrabold text-[#321e18]">{order.customer_name}</h3>
                        <span className="text-xs font-semibold text-stone-400">#{order.id.slice(0, 8).toUpperCase()}</span>
                      </div>
                      <p className="mt-0.5 break-all text-xs text-stone-500">{order.customer_email}</p>
                      <p className="mt-1 text-xs text-stone-400">Placed {dateTimePKT(order.created_at)} PKT</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <span className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize ${statusClass(order.status)}`}>{order.status}</span>
                    {getPreorderLabel(order) && (
                      <span className="rounded-full border border-[#e5cfb7] bg-[#f9efe5] px-3 py-1.5 text-xs font-bold text-[#8a5638]">{getPreorderLabel(order)}</span>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.8fr)]">
                  <div className="space-y-4">
                    {order.reservation_id && order.reservation_at ? (
                      <div className="rounded-xl border border-[#e7d5c2] bg-[#fbf5ed] p-4">
                        <p className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#8c5a3b]"><CalendarClock size={17} />Table Reservation</p>
                        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                          <div><p className="text-[11px] text-stone-500">Table</p><p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#321e18]"><Table2 size={15} />Table {order.table_number ?? "—"}</p></div>
                          <div><p className="text-[11px] text-stone-500">Booking time (PKT)</p><p className="mt-1 text-sm font-bold text-[#321e18]">{dateTimePKT(order.reservation_at)}</p></div>
                          <div><p className="text-[11px] text-stone-500">Booking status</p><p className="mt-1 text-sm font-bold capitalize text-[#321e18]">{order.reservation_status ?? "Unknown"}</p></div>
                        </div>
                        {order.reservation_status === "cancelled" && (
                          <p className="mt-3 flex items-center gap-2 text-xs font-bold text-red-700"><AlertCircle size={15} />Reservation cancelled — review this order before preparing.</p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-500">Older order — no reservation link saved.</div>
                    )}
                    <div className="rounded-xl border border-[#efe8df] p-4">
                      <p className="mb-3 flex items-center gap-2 text-sm font-bold text-[#321e18]"><ShoppingBag size={17} className="text-[#a66a42]" />Order Items</p>
                      {order.items.length ? order.items.map((item) => (
                        <div key={item.id} className="flex items-start justify-between gap-3 py-1.5 text-sm">
                          <span className="min-w-0 text-stone-600">{item.name} <span className="text-stone-400">× {item.quantity}</span></span>
                          <span className="shrink-0 font-bold text-[#321e18]">{money(item.lineTotal ?? item.unitPrice * item.quantity)}</span>
                        </div>
                      )) : <p className="text-sm text-stone-400">No item details available.</p>}
                    </div>
                  </div>
                  <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#efe8df] bg-[#fffdfa] p-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Order Total</p>
                      <p className="mt-1 text-2xl font-black text-[#321e18]">{money(order.total)}</p>
                      <p className="mt-2 text-xs leading-5 text-stone-500">{order.is_pre_order ? "Advance order scheduled for the linked table booking." : "Customer order awaiting its relevant status action."}</p>
                    </div>
                    <div className="space-y-2">
                      {order.status === "pending" && permissions?.canConfirm && (
                        <button type="button" disabled={!!updatingId} onClick={() => void changeStatus(order, "confirmed")}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#51372b] disabled:opacity-50">
                          {updatingId === order.id ? <Loader2 size={17} className="animate-spin" /> : <CheckCircle2 size={17} />}Confirm Order
                        </button>
                      )}
                      {order.status === "confirmed" && permissions?.canComplete && (
                        <div className="space-y-2">
                          {completionRestriction(order, now) && (
                            <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                              <LockKeyhole size={17} className="mt-0.5 shrink-0" />
                              <span>{completionRestriction(order, now)}</span>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={!!updatingId || !!completionRestriction(order, now)}
                            onClick={() => void changeStatus(order, "completed")}
                            title={completionRestriction(order, now) ?? "Mark this confirmed order as completed"}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500 disabled:opacity-70"
                          >
                            {updatingId === order.id ? (
                              <Loader2 size={17} className="animate-spin" />
                            ) : completionRestriction(order, now) ? (
                              <LockKeyhole size={17} />
                            ) : (
                              <CheckCheck size={17} />
                            )}
                            {completionRestriction(order, now) ? "Completion Locked" : "Mark Completed"}
                          </button>
                        </div>
                      )}
                      {(order.status === "pending" || order.status === "confirmed") && permissions?.canCancel && (
                        <button type="button" disabled={!!updatingId} onClick={() => { setCancelTarget(order); setCancelReason(""); }}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"><XCircle size={17} />Cancel Order</button>
                      )}
                      {order.status === "completed" && <p className="flex items-center gap-2 text-sm font-bold text-emerald-700"><CheckCircle2 size={18} />Order completed</p>}
                      {order.status === "cancelled" && <p className="flex items-center gap-2 text-sm font-bold text-rose-700"><XCircle size={18} />Order cancelled</p>}
                      {order.status === "pending" && !permissions?.canConfirm && <p className="text-xs text-stone-500">Awaiting confirmation from authorised staff.</p>}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#efe7de] px-5 py-4">
            <span className="text-sm text-stone-500">Page {pagination.page} of {pagination.totalPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={loading || !pagination.hasPreviousPage} onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e5d8cb] px-3 py-2 text-sm font-semibold disabled:opacity-40"><ChevronLeft size={16} />Previous</button>
              <button type="button" disabled={loading || !pagination.hasNextPage} onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#e5d8cb] px-3 py-2 text-sm font-semibold disabled:opacity-40">Next<ChevronRight size={16} /></button>
            </div>
          </div>
        )}
      </section>

      {/* Cancellation dialog */}
      {cancelTarget && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="cancel-order-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h2 id="cancel-order-title" className="text-xl font-extrabold text-[#321e18]">Cancel Order?</h2>
              <button type="button" aria-label="Close" disabled={!!updatingId} onClick={() => setCancelTarget(null)}><X size={20} /></button>
            </div>
            <p className="mt-3 text-sm leading-6 text-stone-600">Order #{cancelTarget.id.slice(0, 8).toUpperCase()} — provide a reason of at least 5 characters.</p>
            <label htmlFor="cancel-reason" className="mt-5 block text-sm font-semibold">Cancellation Reason</label>
            <textarea id="cancel-reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} maxLength={500} rows={3}
              className="mt-2 w-full rounded-xl border border-stone-300 p-3 outline-none focus:border-[#a66a42]" placeholder="Why is this order being cancelled?" />
            <p className="mt-2 text-xs text-stone-400">{cancelReason.trim().length}/500 characters</p>
            <div className="mt-5 flex gap-3">
              <button type="button" disabled={!!updatingId} onClick={() => setCancelTarget(null)} className="flex-1 rounded-xl border border-stone-300 p-3 font-semibold">Keep Order</button>
              <button type="button" disabled={!!updatingId || !canCancelReason} onClick={() => void changeStatus(cancelTarget, "cancelled", cancelReason.trim())}
                className="flex-1 rounded-xl bg-red-600 p-3 font-semibold text-white disabled:opacity-50">{updatingId ? "Cancelling..." : "Confirm Cancel"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // Super Admin already has a protected layout and sidebar.
  if (isAdmin) return main;

  // Staff get a standalone, responsive operations workspace.
  return (
    <div className="min-h-screen bg-[#f8f5f0] text-[#321e18] lg:flex">
      {mobileMenuOpen && <button type="button" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 z-40 bg-black/40 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 transform border-r border-[#e5d8ca] bg-[#321e18] text-white transition-transform lg:static lg:min-h-screen lg:translate-x-0 ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-6">
          <Link href="/staff/orders" className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#a66a42] text-white"><Coffee size={23} /></span>
            <span><span className="block text-sm font-black tracking-wide">BREW & BEAN</span><span className="mt-1 block text-[10px] uppercase tracking-[0.17em] text-[#e1b798]">Staff Operations</span></span>
          </Link>
          <button type="button" aria-label="Close menu" className="rounded-lg p-1 text-white/70 lg:hidden" onClick={() => setMobileMenuOpen(false)}><X size={20} /></button>
        </div>
        <nav aria-label="Staff workspace" className="space-y-2 p-4">
          <p className="px-3 pb-2 pt-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#c5a58e]">Workspace</p>
          <Link href="/staff/orders" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 rounded-xl bg-white/15 px-4 py-3 text-sm font-bold text-white"><ClipboardList size={19} />Order Management</Link>
          <p className="px-3 pt-3 text-xs leading-5 text-[#c4a995]">Your actions are limited by the permissions assigned by the Super Administrator.</p>
        </nav>
        <div className="mt-5 border-t border-white/10 p-4 lg:mt-8">
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/10 p-3">
            <span className="rounded-lg bg-white/10 p-2"><ShieldCheck size={18} /></span>
            <div className="min-w-0"><p className="truncate text-sm font-bold">{staffName}</p><p className="truncate text-xs text-[#d2b29d]">{staffRole}</p></div>
          </div>
          <button type="button" disabled={signingOut} onClick={() => void signOut()} className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50">
            {signingOut ? <Loader2 size={17} className="animate-spin" /> : <LogOut size={17} />}Sign Out
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e9ddd0] bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Open staff navigation" onClick={() => setMobileMenuOpen(true)} className="rounded-lg border border-stone-200 p-2 lg:hidden"><Menu size={20} /></button>
            <span className="text-sm font-bold text-[#321e18]">Staff Dashboard</span>
            <span className="hidden text-sm text-stone-400 sm:inline">/ Orders</span>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-[#f8f4ed] px-3 py-2 text-xs font-bold text-[#80583b]"><span className="h-2 w-2 rounded-full bg-emerald-500" />{staffRole}</div>
        </header>
        {main}
      </div>
    </div>
  );
}
