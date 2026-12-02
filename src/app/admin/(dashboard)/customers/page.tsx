
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  Users,
  UserRound,
  Award,
  Gift,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  X,
  ShoppingBag,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

type CustomerRole =
  | "regular_customer"
  | "loyalty_member";

type RoleFilter = CustomerRole | "all";

interface Customer {
  user_id: string;
  name: string;
  email: string;
  email_verified: boolean;

  role_name: CustomerRole;
  display_name: string;

  loyalty_points: string;
  lifetime_points_earned: string;
  lifetime_points_redeemed: string;

  loyalty_joined_at: string | null;
  registered_at: string;

  total_orders: number;
  completed_orders: number;
}

interface Statistics {
  total_customers: number;
  regular_customers: number;
  loyalty_members: number;
  total_loyalty_points: string;
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface CustomersResponse {
  success: boolean;
  customers: Customer[];
  statistics: Statistics;
  pagination: Pagination;
  error?: string;
}

// ============================================
// INITIAL VALUES
// ============================================

const INITIAL_STATISTICS: Statistics = {
  total_customers: 0,
  regular_customers: 0,
  loyalty_members: 0,
  total_loyalty_points: "0",
};

const INITIAL_PAGINATION: Pagination = {
  page: 1,
  pageSize: 25,
  total: 0,
  totalPages: 1,
};

// ============================================
// FORMAT HELPERS
// ============================================

function formatPoints(
  value: string | number
): string {
  try {
    return BigInt(value).toLocaleString("en-PK");
  } catch {
    return "0";
  }
}

function formatDate(
  value: string | null
): string {
  if (!value) return "Not applicable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase() || "C"
  );
}

// ============================================
// CUSTOMERS DASHBOARD
// ============================================

export default function AdminCustomersPage() {
  const [customers, setCustomers] =
    useState<Customer[]>([]);

  const [statistics, setStatistics] =
    useState<Statistics>(INITIAL_STATISTICS);

  const [pagination, setPagination] =
    useState<Pagination>(INITIAL_PAGINATION);

  // Filters

  const [searchInput, setSearchInput] =
    useState("");

  const [search, setSearch] = useState("");

  const [roleFilter, setRoleFilter] =
    useState<RoleFilter>("all");

  const [page, setPage] = useState(1);

  // Request state

  const [loading, setLoading] =
    useState(true);

  const [updating, setUpdating] =
    useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  // Membership confirmation

  const [selectedCustomer, setSelectedCustomer] =
    useState<Customer | null>(null);

  // ==========================================
  // LOAD CUSTOMERS
  // ==========================================

  const loadCustomers = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          search,
          role: roleFilter,
          page: String(page),
        });

        const response = await fetch(
          `/api/admin/customers?${params.toString()}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal,
          }
        );

        const data: CustomersResponse =
          await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error ||
              "Unable to retrieve customers."
          );
        }

        if (signal.aborted) return;

        setCustomers(data.customers);
        setStatistics(data.statistics);
        setPagination(data.pagination);

        if (page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
        }
      } catch (error) {
        if (signal.aborted) return;

        setCustomers([]);

        setError(
          error instanceof Error
            ? error.message
            : "Unable to load customers."
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [search, roleFilter, page]
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadCustomers(controller.signal);

    return () => controller.abort();
  }, [loadCustomers, refreshKey]);

  // ==========================================
  // SEARCH AND FILTERS
  // ==========================================

  function handleSearch(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setPage(1);
    setSearch(searchInput.trim());
    setSuccess("");
  }

  function changeFilter(filter: RoleFilter) {
    setRoleFilter(filter);
    setPage(1);
    setSuccess("");
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setRoleFilter("all");
    setPage(1);
    setSuccess("");
  }

  function refreshCustomers() {
    setRefreshKey((previous) => previous + 1);
  }

  // ==========================================
  // UPDATE CUSTOMER MEMBERSHIP
  // ==========================================

  async function updateMembership() {
    if (!selectedCustomer || updating) {
      return;
    }

    const customer = selectedCustomer;

    const newRole: CustomerRole =
      customer.role_name === "loyalty_member"
        ? "regular_customer"
        : "loyalty_member";

    setUpdating(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/admin/customers",
        {
          method: "PATCH",
          credentials: "same-origin",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            userId: customer.user_id,
            role: newRole,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            "Unable to update membership."
        );
      }

      setSuccess(
        newRole === "loyalty_member"
          ? `${customer.name} is now a Loyalty Member.`
          : `${customer.name} is now a Regular Customer.`
      );

      setSelectedCustomer(null);

      refreshCustomers();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Membership update failed."
      );
    } finally {
      setUpdating(false);
    }
  }

  // ==========================================
  // STATISTICS CARDS
  // ==========================================

  const statsCards = [
    {
      label: "Total Customers",
      value: statistics.total_customers,
      icon: Users,
      description: "All registered customers",
      color: "bg-[#f0e5d8] text-[#795034]",
    },
    {
      label: "Regular Customers",
      value: statistics.regular_customers,
      icon: UserRound,
      description: "Standard customer accounts",
      color: "bg-stone-100 text-stone-600",
    },
    {
      label: "Loyalty Members",
      value: statistics.loyalty_members,
      icon: Award,
      description: "Rewards programme members",
      color: "bg-amber-100 text-amber-700",
    },
    {
      label: "Outstanding Points",
      value: statistics.total_loyalty_points,
      icon: Gift,
      description: "Total unspent reward points",
      color: "bg-emerald-100 text-emerald-700",
    },
  ];

  // ==========================================
  // DASHBOARD INTERFACE
  // ==========================================

  return (
    <div className="space-y-6 pb-8">

      {/* PAGE HEADER */}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
            Customer Management
          </p>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#321e18]">
            Customers
          </h1>

          <p className="mt-2 text-sm leading-6 text-stone-500">
            Manage customer accounts, loyalty
            memberships and rewards balances.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshCustomers}
          disabled={loading || updating}
          className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-[#321e18] transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* SUCCESS MESSAGE */}

      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          <CheckCircle2
            size={20}
            className="shrink-0"
          />

          <span className="flex-1">
            {success}
          </span>

          <button
            type="button"
            aria-label="Dismiss success message"
            onClick={() => setSuccess("")}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* ERROR MESSAGE */}

      {error && !selectedCustomer && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle
            size={20}
            className="shrink-0"
          />

          <span className="flex-1">
            {error}
          </span>

          <button
            type="button"
            aria-label="Dismiss error message"
            onClick={() => setError("")}
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* STATISTICS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statsCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-stone-500">
                    {card.label}
                  </p>

                  <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#321e18]">
                    {formatPoints(card.value)}
                  </p>
                </div>

                <div
                  className={`rounded-xl p-3 ${card.color}`}
                >
                  <Icon size={22} />
                </div>
              </div>

              <p className="mt-4 text-xs text-stone-500">
                {card.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* CUSTOMER MANAGEMENT PANEL */}

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">

        {/* PANEL HEADING */}

        <div className="border-b border-stone-100 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#321e18]">
            Customer Directory
          </h2>

          <p className="mt-1 text-sm text-stone-500">
            Search registered accounts and manage
            membership privileges.
          </p>

          {/* SEARCH FORM */}

          <form
            onSubmit={handleSearch}
            className="mt-5 flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search
                size={19}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
              />

              <input
                type="search"
                aria-label="Search customers"
                placeholder="Search by name or email..."
                maxLength={100}
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(event.target.value)
                }
                className="w-full rounded-xl border border-stone-300 bg-white py-3 pl-12 pr-4 text-sm text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10"
              />
            </div>

            <button
              type="submit"
              className="rounded-xl bg-[#321e18] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#503428]"
            >
              Search
            </button>

            {(searchInput ||
              search ||
              roleFilter !== "all") && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-stone-300 px-4 py-3 text-sm font-medium text-stone-600 hover:bg-stone-50"
              >
                Clear Filters
              </button>
            )}
          </form>

          {/* ROLE FILTERS */}

          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                {
                  value: "all",
                  label: "All Customers",
                },
                {
                  value: "regular_customer",
                  label: "Regular Customers",
                },
                {
                  value: "loyalty_member",
                  label: "Loyalty Members",
                },
              ] as const
            ).map((filter) => (
              <button
                type="button"
                key={filter.value}
                onClick={() =>
                  changeFilter(filter.value)
                }
                aria-pressed={
                  roleFilter === filter.value
                }
                className={`rounded-lg px-4 py-2.5 text-xs font-semibold transition ${
                  roleFilter === filter.value
                    ? "bg-[#321e18] text-white"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* LOADING STATE */}

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 p-8">
            <Loader2
              size={32}
              className="animate-spin text-[#a66a42]"
            />

            <p className="text-sm text-stone-500">
              Loading customers...
            </p>
          </div>
        ) : error && customers.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center p-8 text-center">
            <AlertCircle
              size={36}
              className="text-red-500"
            />

            <h3 className="mt-4 font-bold text-[#321e18]">
              Unable to load customers
            </h3>

            <button
              type="button"
              onClick={refreshCustomers}
              className="mt-4 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-semibold text-white"
            >
              Try Again
            </button>
          </div>
        ) : customers.length === 0 ? (

          /* EMPTY STATE */

          <div className="flex min-h-64 flex-col items-center justify-center p-8 text-center">
            <div className="rounded-2xl bg-[#f8f4ed] p-5">
              <Users
                size={36}
                className="text-[#a66a42]"
              />
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#321e18]">
              No customers found
            </h3>

            <p className="mt-2 max-w-sm text-sm text-stone-500">
              No customer accounts match your
              current search or membership filter.
            </p>

            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-semibold text-white"
            >
              Clear Filters
            </button>
          </div>
        ) : (

          /* CUSTOMER CARDS */

          <div className="grid grid-cols-1 gap-4 bg-[#faf8f5] p-4 sm:p-6 2xl:grid-cols-2">
            {customers.map((customer) => {
              const isLoyaltyMember =
                customer.role_name ===
                "loyalty_member";

              return (
                <article
                  key={customer.user_id}
                  className="rounded-2xl border border-stone-200 bg-white p-5 transition hover:shadow-md"
                >

                  {/* CUSTOMER IDENTITY */}

                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                        isLoyaltyMember
                          ? "bg-amber-100 text-amber-800"
                          : "bg-[#ead6c0] text-[#795034]"
                      }`}
                    >
                      {getInitials(customer.name)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-bold text-[#321e18]">
                        {customer.name}
                      </h3>

                      <p className="mt-1 break-all text-xs text-stone-500">
                        {customer.email}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                            isLoyaltyMember
                              ? "bg-amber-100 text-amber-800"
                              : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {isLoyaltyMember ? (
                            <Award size={13} />
                          ) : (
                            <UserRound size={13} />
                          )}

                          {customer.display_name}
                        </span>

                        {customer.email_verified && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <ShieldCheck size={13} />
                            Verified
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* LOYALTY POINTS */}

                  <div className="mt-5 rounded-xl border border-[#ebdfd0] bg-[#faf6ef] p-4">
                    <div className="flex items-center gap-2 text-[#795034]">
                      <Gift size={17} />

                      <p className="text-xs font-semibold">
                        Available Points
                      </p>
                    </div>

                    <p className="mt-2 text-2xl font-extrabold text-[#321e18]">
                      {formatPoints(
                        customer.loyalty_points
                      )}

                      <span className="ml-1 text-xs font-medium text-stone-500">
                        pts
                      </span>
                    </p>

                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#e8ddcf] pt-3">
                      <div>
                        <p className="text-[11px] text-stone-500">
                          Lifetime Earned
                        </p>

                        <p className="mt-1 text-sm font-bold text-emerald-700">
                          {formatPoints(
                            customer.lifetime_points_earned
                          )}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-stone-500">
                          Lifetime Redeemed
                        </p>

                        <p className="mt-1 text-sm font-bold text-[#795034]">
                          {formatPoints(
                            customer.lifetime_points_redeemed
                          )}
                        </p>
                      </div>
                    </div>

                    {!isLoyaltyMember && (
                      <p className="mt-3 text-[11px] leading-5 text-stone-500">
                        Loyalty earning and redemption
                        are unavailable for this role.
                      </p>
                    )}
                  </div>

                  {/* ORDER STATISTICS */}

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-stone-100 p-3">
                      <div className="flex items-center gap-2 text-stone-500">
                        <ShoppingBag size={15} />

                        <p className="text-xs">
                          Total Orders
                        </p>
                      </div>

                      <p className="mt-2 text-lg font-bold text-[#321e18]">
                        {customer.total_orders}
                      </p>
                    </div>

                    <div className="rounded-xl border border-stone-100 p-3">
                      <div className="flex items-center gap-2 text-stone-500">
                        <CheckCircle2 size={15} />

                        <p className="text-xs">
                          Completed
                        </p>
                      </div>

                      <p className="mt-2 text-lg font-bold text-emerald-700">
                        {customer.completed_orders}
                      </p>
                    </div>
                  </div>

                  {/* CUSTOMER DATES */}

                  <div className="mt-4 space-y-2 text-xs text-stone-500">
                    <div className="flex items-center gap-2">
                      <CalendarDays size={14} />

                      <span>
                        Registered:{" "}
                        {formatDate(
                          customer.registered_at
                        )}
                      </span>
                    </div>

                    {customer.loyalty_joined_at && (
                      <div className="flex items-center gap-2">
                        <Award size={14} />

                        <span>
                          First joined loyalty:{" "}
                          {formatDate(
                            customer.loyalty_joined_at
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* MEMBERSHIP ACTION */}

                  <div className="mt-5 border-t border-stone-100 pt-4">
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => {
                        setError("");
                        setSelectedCustomer(customer);
                      }}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition disabled:opacity-50 ${
                        isLoyaltyMember
                          ? "border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                          : "bg-[#321e18] text-white hover:bg-[#503428]"
                      }`}
                    >
                      {isLoyaltyMember ? (
                        <>
                          <ArrowDownRight size={16} />
                          Change to Regular Customer
                        </>
                      ) : (
                        <>
                          <ArrowUpRight size={16} />
                          Upgrade to Loyalty Member
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* PAGINATION */}

        {!loading && !error && pagination.total > 0 && (
          <div className="flex flex-col items-center justify-between gap-4 border-t border-stone-200 p-5 sm:flex-row">
            <p className="text-xs text-stone-500">
              Showing{" "}
              {Math.min(
                (pagination.page - 1) *
                  pagination.pageSize +
                  1,
                pagination.total
              )}
              –
              {Math.min(
                pagination.page *
                  pagination.pageSize,
                pagination.total
              )}{" "}
              of {pagination.total} customers
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() =>
                  setPage((previous) => previous - 1)
                }
                className="rounded-lg border border-stone-300 p-2 text-[#321e18] hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={18} />
              </button>

              <span className="text-xs font-semibold text-stone-600">
                Page {pagination.page} of{" "}
                {pagination.totalPages}
              </span>

              <button
                type="button"
                aria-label="Next page"
                disabled={
                  page >= pagination.totalPages
                }
                onClick={() =>
                  setPage((previous) => previous + 1)
                }
                className="rounded-lg border border-stone-300 p-2 text-[#321e18] hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* MEMBERSHIP CONFIRMATION DIALOG */}

      {selectedCustomer && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="membership-dialog-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="rounded-xl bg-[#f0e5d8] p-3 text-[#795034]">
                <Award size={25} />
              </div>

              <button
                type="button"
                autoFocus
                disabled={updating}
                aria-label="Close confirmation"
                onClick={() =>
                  setSelectedCustomer(null)
                }
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 disabled:opacity-40"
              >
                <X size={20} />
              </button>
            </div>

            <h2
              id="membership-dialog-title"
              className="mt-5 text-xl font-extrabold text-[#321e18]"
            >
              {selectedCustomer.role_name ===
              "loyalty_member"
                ? "Remove Loyalty Membership?"
                : "Activate Loyalty Membership?"}
            </h2>

            <p className="mt-3 text-sm leading-6 text-stone-600">
              {selectedCustomer.role_name ===
              "loyalty_member"
                ? `${selectedCustomer.name} will become a Regular Customer and will no longer be eligible to earn or redeem loyalty points. Their existing points will be preserved.`
                : `${selectedCustomer.name} will become a Loyalty Member and gain access to loyalty rewards, subject to the programme settings.`}
            </p>

            <div className="mt-4 rounded-xl bg-stone-100 p-4">
              <p className="text-xs text-stone-500">
                Customer
              </p>

              <p className="mt-1 font-bold text-[#321e18]">
                {selectedCustomer.name}
              </p>

              <p className="mt-1 break-all text-xs text-stone-500">
                {selectedCustomer.email}
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={updating}
                onClick={() =>
                  setSelectedCustomer(null)
                }
                className="rounded-xl border border-stone-300 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={updating}
                onClick={updateMembership}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#321e18] px-4 py-3 text-sm font-bold text-white hover:bg-[#503428] disabled:opacity-50"
              >
                {updating ? (
                  <>
                    <Loader2
                      size={17}
                      className="animate-spin"
                    />
                    Updating...
                  </>
                ) : (
                  "Confirm Change"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
