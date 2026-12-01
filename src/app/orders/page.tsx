"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  XCircle,
  AlertCircle,
  ReceiptText,
  LogIn,
} from "lucide-react";

import {
  formatCartPrice,
} from "@/components/cart/cart-provider";

// ============================================
// TYPES
// ============================================

type OrderStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

type OrderFilter = "all" | OrderStatus;

interface OrderItem {
  id: string;
  menuItemId: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

interface CustomerOrder {
  id: string;
  status: OrderStatus;
  subtotal: number;
  discount_amount: number;
  total: number;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

interface OrderStatistics {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

interface OrdersResponse {
  success: boolean;
  error?: string;

  customer?: {
    name: string;
    email: string;
  };

  orders?: CustomerOrder[];
  pagination?: Pagination;
  statistics?: OrderStatistics;
}

// ============================================
// CONSTANTS
// ============================================

const PAGE_SIZE = 10;

const FILTERS: {
  value: OrderFilter;
  label: string;
}[] = [
  { value: "all", label: "All Orders" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const EMPTY_STATISTICS: OrderStatistics = {
  total: 0,
  pending: 0,
  confirmed: 0,
  completed: 0,
  cancelled: 0,
};

const EMPTY_PAGINATION: Pagination = {
  page: 1,
  limit: PAGE_SIZE,
  total: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

// ============================================
// HELPERS
// ============================================

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Karachi",
  }).format(date);
}

function shortOrderId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function getStatusLabel(status: OrderStatus): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "confirmed":
      return "Confirmed";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
  }
}

function getStatusDescription(
  status: OrderStatus
): string {
  switch (status) {
    case "pending":
      return "Your order is waiting for staff confirmation.";

    case "confirmed":
      return "Our team has accepted your order.";

    case "completed":
      return "Your order has been completed.";

    case "cancelled":
      return "This order has been cancelled.";
  }
}

function statusColor(status: OrderStatus): string {
  switch (status) {
    case "pending":
      return "border-amber-200 bg-amber-50 text-amber-800";

    case "confirmed":
      return "border-blue-200 bg-blue-50 text-blue-800";

    case "completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";

    case "cancelled":
      return "border-red-200 bg-red-50 text-red-800";
  }
}

function StatusIcon({
  status,
  size = 17,
}: {
  status: OrderStatus;
  size?: number;
}) {
  switch (status) {
    case "pending":
      return <Clock3 size={size} />;

    case "confirmed":
      return <CheckCircle2 size={size} />;

    case "completed":
      return <PackageCheck size={size} />;

    case "cancelled":
      return <XCircle size={size} />;
  }
}

// ============================================
// ORDER PROGRESS
// ============================================

function OrderProgress({
  status,
}: {
  status: OrderStatus;
}) {
  if (status === "cancelled") {
    return (
      <div className="rounded-xl border border-red-100 bg-red-50 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-red-700">
          <XCircle size={18} />
          Order Cancelled
        </div>

        <p className="mt-2 text-xs leading-5 text-red-600">
          This order will not proceed to completion.
        </p>
      </div>
    );
  }

  const steps = [
    { label: "Placed", value: 1 },
    { label: "Confirmed", value: 2 },
    { label: "Completed", value: 3 },
  ];

  const currentStep =
    status === "completed"
      ? 3
      : status === "confirmed"
        ? 2
        : 1;

  return (
    <div className="rounded-xl bg-[#f8f4ed] p-4">
      <div className="flex items-center">
        {steps.map((step, index) => {
          const done = step.value <= currentStep;

          return (
            <div
              key={step.value}
              className="flex min-w-0 flex-1 items-center"
            >
              <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold ${
                    done
                      ? "bg-[#321e18] text-white"
                      : "border border-stone-300 bg-white text-stone-400"
                  }`}
                >
                  {done ? <CheckCircle2 size={17} /> : step.value}
                </div>

                <span
                  className={`text-[11px] font-semibold ${
                    done
                      ? "text-[#321e18]"
                      : "text-stone-400"
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {index < steps.length - 1 && (
                <div
                  className={`mb-5 h-0.5 w-5 shrink-0 sm:w-10 ${
                    currentStep > step.value
                      ? "bg-[#321e18]"
                      : "bg-stone-200"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================
// ORDER CARD
// ============================================

function OrderCard({
  order,
  onCancel,
  cancelling,
}: {
  order: CustomerOrder;
  onCancel: (order: CustomerOrder) => void;
  cancelling: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const totalQuantity = order.items.reduce(
    (total, item) => total + item.quantity,
    0
  );

  return (
    <article className="overflow-hidden rounded-2xl border border-[#e8ddcf] bg-white shadow-sm">
      {/* Order heading */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 bg-[#fffdf9] p-5 sm:p-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#a66a42]">
            Order Reference
          </p>

          <h3 className="text-xl font-extrabold text-[#321e18]">
            #{shortOrderId(order.id)}
          </h3>

          <p className="mt-2 flex items-center gap-2 text-xs text-stone-500">
            <CalendarDays size={15} />
            {formatDate(order.created_at)}
          </p>
        </div>

        <div className="flex flex-col items-end gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${statusColor(
              order.status
            )}`}
          >
            <StatusIcon status={order.status} />
            {getStatusLabel(order.status)}
          </span>

          <span className="text-xl font-extrabold text-[#321e18]">
            {formatCartPrice(order.total)}
          </span>
        </div>
      </div>

      {/* Order overview */}
      <div className="p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-600">
            <strong className="text-[#321e18]">
              {totalQuantity}
            </strong>{" "}
            {totalQuantity === 1 ? "item" : "items"} in this
            order
          </p>

          <p className="text-xs text-stone-500">
            Last updated: {formatDate(order.updated_at)}
          </p>
        </div>

        <OrderProgress status={order.status} />

        <p className="mt-4 text-sm leading-6 text-stone-600">
          {getStatusDescription(order.status)}
        </p>

        {/* Customer cancellations are available only before staff confirmation. */}
        {order.status === "pending" && (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-5 text-amber-900">
              Changed your plans? You can cancel while this order is pending.
              Once staff confirm it, please contact the café.
            </p>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => onCancel(order)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {cancelling ? <Loader2 size={17} className="animate-spin" /> : <XCircle size={17} />}
              Cancel Order
            </button>
          </div>
        )}

        {/* Expand / collapse */}
        <button
          type="button"
          onClick={() => setExpanded((previous) => !previous)}
          aria-expanded={expanded}
          className="mt-5 flex w-full items-center justify-between rounded-xl border border-[#e6d9c9] bg-white px-4 py-3.5 text-sm font-bold text-[#321e18] transition hover:bg-[#f8f4ed]"
        >
          <span className="flex items-center gap-2">
            <ReceiptText size={18} />
            {expanded ? "Hide Order Details" : "View Order Details"}
          </span>

          <span className="text-[#a66a42]">
            {expanded ? "−" : "+"}
          </span>
        </button>

        {expanded && (
          <div className="mt-5 space-y-5">
            <div>
              <h4 className="mb-4 text-sm font-bold text-[#321e18]">
                Ordered Products
              </h4>

              <div className="space-y-4">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4 last:border-0"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f4e7d8] text-[#a66a42]">
                        <Coffee size={20} />
                      </div>

                      <div>
                        <p className="text-sm font-bold text-[#321e18]">
                          {item.name}
                        </p>

                        <p className="mt-1 text-xs text-stone-500">
                          {item.quantity} ×{" "}
                          {formatCartPrice(item.unitPrice)}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 text-sm font-bold text-[#321e18]">
                      {formatCartPrice(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="space-y-3 rounded-xl bg-[#f8f4ed] p-5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>{formatCartPrice(order.subtotal)}</span>
              </div>

              {order.discount_amount > 0 && (
                <div className="flex justify-between font-medium text-emerald-700">
                  <span>Discount</span>
                  <span>
                    -{formatCartPrice(order.discount_amount)}
                  </span>
                </div>
              )}

              <div className="flex justify-between border-t border-[#dfd0bf] pt-3 text-base font-extrabold text-[#321e18]">
                <span>Order Total</span>
                <span>{formatCartPrice(order.total)}</span>
              </div>
            </div>

            <div className="rounded-lg border border-stone-100 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Full Order ID
              </p>

              <p className="mt-2 break-all font-mono text-xs text-[#321e18]">
                {order.id}
              </p>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

// ============================================
// CUSTOMER ORDER HISTORY PAGE
// ============================================

export default function OrdersPage() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);

  const [customerName, setCustomerName] = useState("");

  const [filter, setFilter] = useState<OrderFilter>("all");
  const [page, setPage] = useState(1);

  const [statistics, setStatistics] =
    useState<OrderStatistics>(EMPTY_STATISTICS);

  const [pagination, setPagination] =
    useState<Pagination>(EMPTY_PAGINATION);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cancelTarget, setCancelTarget] = useState<CustomerOrder | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [accessState, setAccessState] = useState<
    "allowed" | "login" | "forbidden"
  >("allowed");

  // ==========================================
  // FETCH ORDERS
  // ==========================================

  const loadOrders = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          status: filter,
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        const response = await fetch(
          `/api/orders/my?${params.toString()}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal,
          }
        );

        let result: OrdersResponse;

        try {
          result = (await response.json()) as OrdersResponse;
        } catch {
          throw new Error(
            "The server returned an invalid response."
          );
        }

        if (signal?.aborted) return;

        if (response.status === 401) {
          setAccessState("login");
          setOrders([]);
          return;
        }

        if (response.status === 403) {
          setAccessState("forbidden");
          setOrders([]);
          return;
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.error ||
              "Unable to retrieve your orders."
          );
        }

        setAccessState("allowed");
        setOrders(
          Array.isArray(result.orders) ? result.orders : []
        );

        setCustomerName(result.customer?.name ?? "");

        setStatistics(
          result.statistics ?? EMPTY_STATISTICS
        );

        setPagination(
          result.pagination ?? EMPTY_PAGINATION
        );
      } catch (err) {
        if (signal?.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your orders."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [filter, page]
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadOrders(controller.signal);

    return () => controller.abort();
  }, [loadOrders]);

  // ==========================================
  // CUSTOMER ORDER CANCELLATION
  // ==========================================

  async function cancelPendingOrder() {
    if (!cancelTarget || cancellingId) return;

    const orderId = cancelTarget.id;
    setCancellingId(orderId);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/orders/${orderId}/cancel`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });

      const result = (await response.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
      };

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to cancel your order.");
      }

      setCancelTarget(null);
      setSuccess(result.message || "Your order was cancelled successfully.");
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to cancel your order.");
      setCancelTarget(null);
    } finally {
      setCancellingId(null);
    }
  }

  // ==========================================
  // FILTER CHANGE
  // ==========================================

  function changeFilter(value: OrderFilter) {
    setFilter(value);
    setPage(1);
  }

  // ==========================================
  // ACCESS STATES
  // ==========================================

  if (!loading && accessState !== "allowed") {
    const needsLogin = accessState === "login";

    return (
      <main className="flex min-h-screen items-center justify-center bg-[#fffaf3] px-5 py-12">
        <div className="w-full max-w-md rounded-3xl border border-[#e8ddcf] bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f8f4ed] text-[#a66a42]">
            {needsLogin ? (
              <LogIn size={30} />
            ) : (
              <AlertCircle size={30} />
            )}
          </div>

          <h1 className="text-2xl font-extrabold text-[#321e18]">
            {needsLogin
              ? "Sign In to View Orders"
              : "Customer Access Required"}
          </h1>

          <p className="mt-4 text-sm leading-7 text-stone-600">
            {needsLogin
              ? "Log in with your customer account to view your order history and track your purchases."
              : "This page is only available to customer accounts. Staff and administrators use their own dashboards."}
          </p>

          <div className="mt-8 flex flex-col gap-3">
            {needsLogin && (
              <Link
                href="/login"
                className="flex items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-3.5 text-sm font-bold text-white"
              >
                Customer Login
                <ArrowRight size={17} />
              </Link>
            )}

            <Link
              href="/"
              className="rounded-xl border border-stone-300 px-5 py-3.5 text-sm font-semibold text-[#321e18]"
            >
              Return to Homepage
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ==========================================
  // MAIN PAGE
  // ==========================================

  return (
    <main className="min-h-screen bg-[#fffaf3] text-[#321e18]">
      {/* Header */}
      <header className="border-b border-[#e8ddcf] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#321e18] text-white">
              <Coffee size={23} />
            </span>

            <span className="text-xl font-black tracking-tight">
              BREW <span className="text-[#a66a42]">&</span> BEAN
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-[#e7d9ca] px-4 py-3 text-sm font-semibold transition hover:bg-[#f8f4ed]"
          >
            <ArrowLeft size={17} />
            Back to Café
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-8 px-5 py-10 lg:px-8">
        {/* Page heading */}
        <section className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
              Your Brew & Bean Account
            </p>

            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              My Orders
            </h1>

            <p className="mt-4 text-sm leading-7 text-stone-600">
              {customerName
                ? `Welcome back, ${customerName}. Review your orders and track their progress.`
                : "Review your previous orders and track their progress."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/reservations"
              className="inline-flex items-center gap-2 rounded-xl border border-[#e7d9ca] bg-white px-5 py-3 text-sm font-bold hover:bg-[#f8f4ed]"
            >
              <CalendarDays size={18} />
              My Reservations
            </Link>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOrders()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#503428] disabled:opacity-50"
          >
            <RefreshCw
              size={18}
              className={loading ? "animate-spin" : ""}
            />
            Refresh Orders
          </button>
          </div>
        </section>

        {/* Statistics */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            {
              label: "All Orders",
              count: statistics.total,
              icon: ShoppingBag,
            },
            {
              label: "Pending",
              count: statistics.pending,
              icon: Clock3,
            },
            {
              label: "Confirmed",
              count: statistics.confirmed,
              icon: CheckCircle2,
            },
            {
              label: "Completed",
              count: statistics.completed,
              icon: PackageCheck,
            },
            {
              label: "Cancelled",
              count: statistics.cancelled,
              icon: XCircle,
            },
          ].map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.label}
                className="rounded-2xl border border-[#e8ddcf] bg-white p-5 shadow-sm"
              >
                <Icon
                  size={22}
                  className="mb-4 text-[#a66a42]"
                />

                <p className="text-xs text-stone-500">
                  {stat.label}
                </p>

                <p className="mt-2 text-3xl font-extrabold">
                  {stat.count}
                </p>
              </div>
            );
          })}
        </section>

        {/* Filters */}
        <section className="rounded-2xl border border-[#e8ddcf] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">
              Order History
            </h2>

            <span className="rounded-full bg-[#f8f4ed] px-3 py-1.5 text-xs font-semibold">
              {pagination.total} Results
            </span>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => changeFilter(item.value)}
                className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  filter === item.value
                    ? "bg-[#321e18] text-white"
                    : "bg-[#f8f4ed] text-stone-600 hover:bg-[#e9dccc]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {success && (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            <p>{success}</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle
              size={19}
              className="mt-0.5 shrink-0"
            />

            <div className="flex-1">
              <p>{error}</p>

              <button
                type="button"
                onClick={() => void loadOrders()}
                className="mt-3 font-bold underline"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* Order list */}
        <section className="space-y-5">
          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-3 rounded-2xl border border-[#e8ddcf] bg-white p-10">
              <Loader2
                size={25}
                className="animate-spin text-[#a66a42]"
              />

              <p className="text-sm text-stone-500">
                Loading your orders...
              </p>
            </div>
          ) : orders.length === 0 && !error ? (
            <div className="rounded-2xl border border-[#e8ddcf] bg-white px-6 py-16 text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f8f4ed] text-[#a66a42]">
                <ShoppingBag size={31} />
              </div>

              <h3 className="text-xl font-bold">
                {filter === "all"
                  ? "No Orders Yet"
                  : `No ${getStatusLabel(
                      filter as OrderStatus
                    )} Orders`}
              </h3>

              <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-stone-500">
                {filter === "all"
                  ? "Your order history will appear here after your first purchase."
                  : "There are no orders matching this status."}
              </p>

              <Link
                href="/#menu"
                className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-6 py-3.5 text-sm font-bold text-white"
              >
                Explore Our Menu
                <ArrowRight size={17} />
              </Link>
            </div>
          ) : (
            orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                onCancel={setCancelTarget}
                cancelling={cancellingId === order.id}
              />
            ))
          )}
        </section>

        {/* Pagination */}
        {!loading && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e8ddcf] bg-white p-5">
            <p className="text-sm text-stone-500">
              Page {pagination.page} of{" "}
              {pagination.totalPages}
            </p>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={
                  !pagination.hasPreviousPage || loading
                }
                onClick={() =>
                  setPage((previous) =>
                    Math.max(1, previous - 1)
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
              >
                <ChevronLeft size={17} />
                Previous
              </button>

              <button
                type="button"
                disabled={!pagination.hasNextPage || loading}
                onClick={() =>
                  setPage((previous) => previous + 1)
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                Next
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}

        {/* Confirm customer-initiated food order cancellation. */}
        {cancelTarget && (
          <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/60 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="cancel-food-order-heading"
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-700">
                <XCircle size={25} />
              </div>
              <h2 id="cancel-food-order-heading" className="text-xl font-extrabold text-[#321e18]">
                Cancel this food order?
              </h2>
              <p className="mt-3 text-sm leading-6 text-stone-600">
                Order #{shortOrderId(cancelTarget.id)} will be cancelled.
                This does not cancel your table reservation.
              </p>
              <p className="mt-3 rounded-xl bg-[#f8f4ed] p-3 text-xs leading-5 text-stone-600">
                You can cancel a table reservation separately under My Reservations,
                provided it has not started and has no active food orders.
              </p>
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
                <button
                  type="button"
                  disabled={!!cancellingId}
                  onClick={() => setCancelTarget(null)}
                  className="flex-1 rounded-xl border border-stone-300 px-4 py-3 text-sm font-bold text-[#321e18] disabled:opacity-50"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  disabled={!!cancellingId}
                  onClick={() => void cancelPendingOrder()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
                >
                  {cancellingId ? <Loader2 size={17} className="animate-spin" /> : <XCircle size={17} />}
                  Confirm Cancellation
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <footer className="border-t border-[#e8ddcf] py-8 text-center text-xs text-stone-500">
          Brew & Bean — Every order, made with care.
        </footer>
      </div>
    </main>
  );
}