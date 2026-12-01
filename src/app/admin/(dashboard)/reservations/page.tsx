
"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Loader2,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

type ReservationStatus =
  | "confirmed"
  | "completed"
  | "cancelled";

type StatusFilter =
  | "all"
  | ReservationStatus;

interface Reservation {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  tableId: string;
  tableNumber: number;
  tableCapacity: number;
  guestCount: number;
  reservationAt: string;
  reservationEndAt: string;
  status: ReservationStatus;
  createdAt: string;
  updatedAt: string;
}

interface Statistics {
  total: number;
  confirmed: number;
  upcoming: number;
  inProgress: number;
  elapsed: number;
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

interface ReservationsResponse {
  success: boolean;
  error?: string;
  message?: string;
  reservations?: Reservation[];
  statistics?: Statistics;
  pagination?: Pagination;
}

// ============================================
// HELPERS
// ============================================

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
  }).format(new Date(value));
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatStatus(status: ReservationStatus) {
  return status.charAt(0).toUpperCase() +
    status.slice(1);
}

function getStatusClass(status: ReservationStatus) {
  switch (status) {
    case "confirmed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";

    case "completed":
      return "bg-blue-50 text-blue-700 border-blue-200";

    case "cancelled":
      return "bg-red-50 text-red-700 border-red-200";
  }
}

function getBookingPhase(reservation: Reservation) {
  if (reservation.status !== "confirmed") {
    return null;
  }

  const now = Date.now();
  const start = new Date(reservation.reservationAt).getTime();
  const end = new Date(reservation.reservationEndAt).getTime();

  if (now < start) return "Upcoming";
  if (now < end) return "In Progress";
  return "Elapsed";
}

function canCancel(reservation: Reservation) {
  return (
    reservation.status === "confirmed" &&
    new Date(reservation.reservationAt).getTime() >
      Date.now()
  );
}

const EMPTY_STATS: Statistics = {
  total: 0,
  confirmed: 0,
  upcoming: 0,
  inProgress: 0,
  elapsed: 0,
  completed: 0,
  cancelled: 0,
};

// ============================================
// STATISTIC CARD
// ============================================

function StatisticCard({
  title,
  value,
  icon: Icon,
  color,
}: {
  title: string;
  value: number;
  icon: typeof CalendarDays;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-stone-500">
            {title}
          </p>

          <p className="mt-3 text-3xl font-extrabold text-[#321e18]">
            {value}
          </p>
        </div>

        <div className={`rounded-xl p-3 ${color}`}>
          <Icon size={23} />
        </div>
      </div>
    </div>
  );
}

// ============================================
// MAIN PAGE
// ============================================

export default function AdminReservationsPage() {
  const [reservations, setReservations] =
    useState<Reservation[]>([]);

  const [statistics, setStatistics] =
    useState<Statistics>(EMPTY_STATS);

  const [pagination, setPagination] =
    useState<Pagination | null>(null);

  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("all");

  const [dateFilter, setDateFilter] =
    useState("");

  const [searchInput, setSearchInput] =
    useState("");

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedReservation, setSelectedReservation] =
    useState<Reservation | null>(null);

  // ==========================================
  // FETCH RESERVATIONS
  // ==========================================

  const fetchReservations = useCallback(
    async (
      signal?: AbortSignal
    ) => {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        status: statusFilter,
      });

      if (dateFilter) {
        params.set("date", dateFilter);
      }

      const response = await fetch(
        `/api/admin/reservations?${params.toString()}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          signal,
        }
      );

      let data: ReservationsResponse;

      try {
        data =
          (await response.json()) as ReservationsResponse;
      } catch {
        throw new Error(
          `Unexpected server response (${response.status}).`
        );
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            "Unable to retrieve reservations."
        );
      }

      if (signal?.aborted) return;

      setReservations(data.reservations ?? []);

      setStatistics(
        data.statistics ?? EMPTY_STATS
      );

      setPagination(
        data.pagination ?? null
      );
    },
    [page, statusFilter, dateFilter]
  );

  // ==========================================
  // AUTOMATIC DATA LOADING
  // ==========================================

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        await fetchReservations(controller.signal);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load reservations."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [fetchReservations]);

  // ==========================================
  // MANUAL REFRESH
  // ==========================================

  async function refreshData() {
    if (refreshing || loading) return;

    setRefreshing(true);
    setError("");
    setSuccess("");

    try {
      await fetchReservations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to refresh reservations."
      );
    } finally {
      setRefreshing(false);
    }
  }

  // ==========================================
  // FILTER HANDLERS
  // ==========================================

  function changeStatus(value: StatusFilter) {
    setStatusFilter(value);
    setPage(1);
    setSearchInput("");
  }

  function changeDate(value: string) {
    setDateFilter(value);
    setPage(1);
  }

  function clearFilters() {
    setStatusFilter("all");
    setDateFilter("");
    setSearchInput("");
    setPage(1);
  }

  // ==========================================
  // LOCAL SEARCH
  // ==========================================

  // Searches the currently loaded page.
  // Server-side pagination and filters remain
  // active independently.

  const search = searchInput.trim().toLowerCase();

  const visibleReservations =
    reservations.filter((reservation) => {
      if (!search) return true;

      return (
        reservation.customerName
          .toLowerCase()
          .includes(search) ||
        reservation.customerEmail
          .toLowerCase()
          .includes(search) ||
        String(reservation.tableNumber)
          .includes(search) ||
        reservation.id
          .toLowerCase()
          .includes(search)
      );
    });

  // ==========================================
  // CANCEL RESERVATION
  // ==========================================

  async function cancelReservation() {
    if (!selectedReservation || cancelling) {
      return;
    }

    setCancelling(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/admin/reservations",
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reservationId: selectedReservation.id,
            action: "cancel",
          }),
        }
      );

      let data: ReservationsResponse;

      try {
        data =
          (await response.json()) as ReservationsResponse;
      } catch {
        throw new Error(
          "The server returned an invalid response."
        );
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            "Unable to cancel reservation."
        );
      }

      setSuccess(
        `Reservation for ${selectedReservation.customerName} cancelled successfully.`
      );

      setSelectedReservation(null);

      await fetchReservations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to cancel reservation."
      );

      setSelectedReservation(null);
    } finally {
      setCancelling(false);
    }
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="space-y-7 pb-12">
      {/* =====================================
          HEADER
      ===================================== */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
            Brew & Bean Administration
          </p>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#321e18]">
            Reservation Management
          </h1>

          <p className="mt-2 text-sm leading-6 text-stone-500">
            Monitor table bookings, customer reservations,
            and café occupancy.
          </p>
        </div>

        <button
          type="button"
          disabled={loading || refreshing}
          onClick={() => void refreshData()}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={
              refreshing ? "animate-spin" : ""
            }
          />
          Refresh
        </button>
      </div>

      {/* =====================================
          FEEDBACK
      ===================================== */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle
            size={20}
            className="mt-0.5 shrink-0"
          />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          <CheckCircle2 size={20} />
          <span>{success}</span>
        </div>
      )}

      {/* =====================================
          STATISTICS
      ===================================== */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatisticCard
          title="Total Reservations"
          value={statistics.total}
          icon={CalendarDays}
          color="bg-[#f8f4ed] text-[#a66a42]"
        />

        <StatisticCard
          title="Upcoming Bookings"
          value={statistics.upcoming}
          icon={Clock3}
          color="bg-amber-50 text-amber-700"
        />

        <StatisticCard
          title="In Progress"
          value={statistics.inProgress}
          icon={Users}
          color="bg-blue-50 text-blue-700"
        />

        <StatisticCard
          title="Cancelled"
          value={statistics.cancelled}
          icon={XCircle}
          color="bg-red-50 text-red-700"
        />
      </div>

      {/* =====================================
          FILTERS
      ===================================== */}

      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-[#321e18]">
            Find Reservations
          </h2>

          <p className="mt-1 text-xs text-stone-500">
            Filter customer bookings by status or date.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {/* STATUS */}
          <div>
            <label
              htmlFor="reservation-status-filter"
              className="mb-2 block text-sm font-semibold text-[#321e18]"
            >
              Reservation Status
            </label>

            <select
              id="reservation-status-filter"
              value={statusFilter}
              onChange={(event) =>
                changeStatus(
                  event.target.value as StatusFilter
                )
              }
              className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm outline-none focus:border-[#a66a42]"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* DATE */}
          <div>
            <label
              htmlFor="reservation-date-filter"
              className="mb-2 block text-sm font-semibold text-[#321e18]"
            >
              Reservation Date
            </label>

            <input
              id="reservation-date-filter"
              type="date"
              value={dateFilter}
              onChange={(event) =>
                changeDate(event.target.value)
              }
              className="w-full rounded-xl border border-stone-300 px-4 py-3 text-sm outline-none focus:border-[#a66a42]"
            />
          </div>

          {/* SEARCH */}
          <div>
            <label
              htmlFor="reservation-search"
              className="mb-2 block text-sm font-semibold text-[#321e18]"
            >
              Search Current Page
            </label>

            <div className="relative">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
              />

              <input
                id="reservation-search"
                type="search"
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(event.target.value)
                }
                placeholder="Name, email, table..."
                className="w-full rounded-xl border border-stone-300 py-3 pl-11 pr-4 text-sm outline-none focus:border-[#a66a42]"
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={clearFilters}
          className="mt-4 text-sm font-semibold text-[#a66a42] hover:underline"
        >
          Clear All Filters
        </button>
      </section>

      {/* =====================================
          RESERVATION LIST
      ===================================== */}

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 p-6">
          <div>
            <h2 className="text-xl font-bold text-[#321e18]">
              Customer Reservations
            </h2>

            <p className="mt-1 text-sm text-stone-500">
              {pagination?.total ?? 0} matching booking(s)
            </p>
          </div>

          <span className="rounded-full bg-[#f8f4ed] px-3 py-1.5 text-xs font-semibold text-[#78523a]">
            Page {page}
          </span>
        </div>

        {/* LOADING */}
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-20 text-stone-500">
            <Loader2
              size={23}
              className="animate-spin"
            />
            Loading reservations...
          </div>
        ) : visibleReservations.length === 0 ? (
          /* EMPTY STATE */
          <div className="px-6 py-20 text-center">
            <CalendarDays
              size={42}
              className="mx-auto text-stone-300"
            />

            <h3 className="mt-5 text-lg font-bold text-[#321e18]">
              No Reservations Found
            </h3>

            <p className="mt-2 text-sm text-stone-500">
              Try adjusting your filters or search.
            </p>
          </div>
        ) : (
          /* RESERVATION CARDS */
          <div className="divide-y divide-stone-100">
            {visibleReservations.map(
              (reservation) => {
                const phase =
                  getBookingPhase(reservation);

                return (
                  <article
                    key={reservation.id}
                    className="p-5 transition hover:bg-[#fffdf9] sm:p-6"
                  >
                    <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                      {/* CUSTOMER */}
                      <div className="flex min-w-0 items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f8f4ed] text-[#a66a42]">
                          <Users size={22} />
                        </div>

                        <div className="min-w-0">
                          <h3 className="font-bold text-[#321e18]">
                            {reservation.customerName}
                          </h3>

                          <p className="mt-1 break-all text-sm text-stone-500">
                            {reservation.customerEmail}
                          </p>

                          <p className="mt-2 break-all text-xs text-stone-400">
                            Booking ID: {reservation.id}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-3 py-1 text-xs font-bold ${getStatusClass(
                                reservation.status
                              )}`}
                            >
                              {formatStatus(
                                reservation.status
                              )}
                            </span>

                            {phase && (
                              <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">
                                {phase}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* BOOKING DETAILS */}
                      <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                        <div>
                          <p className="mb-1 flex items-center gap-1.5 text-xs text-stone-500">
                            <Table2 size={14} />
                            Table
                          </p>

                          <p className="text-sm font-bold text-[#321e18]">
                            Table {reservation.tableNumber}
                          </p>
                        </div>

                        <div>
                          <p className="mb-1 flex items-center gap-1.5 text-xs text-stone-500">
                            <Users size={14} />
                            Guests
                          </p>

                          <p className="text-sm font-bold text-[#321e18]">
                            {reservation.guestCount}
                          </p>
                        </div>

                        <div>
                          <p className="mb-1 flex items-center gap-1.5 text-xs text-stone-500">
                            <CalendarDays size={14} />
                            Date
                          </p>

                          <p className="text-sm font-bold text-[#321e18]">
                            {formatDate(
                              reservation.reservationAt
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="mb-1 flex items-center gap-1.5 text-xs text-stone-500">
                            <Clock3 size={14} />
                            Start Time
                          </p>

                          <p className="text-sm font-bold text-[#321e18]">
                            {formatTime(
                              reservation.reservationAt
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="mb-1 flex items-center gap-1.5 text-xs text-stone-500">
                            <Clock3 size={14} />
                            End Time
                          </p>

                          <p className="text-sm font-bold text-[#321e18]">
                            {formatTime(
                              reservation.reservationEndAt
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="mb-1 text-xs text-stone-500">
                            Seating Capacity
                          </p>

                          <p className="text-sm font-bold text-[#321e18]">
                            {reservation.tableCapacity}
                          </p>
                        </div>
                      </div>

                      {/* ACTIONS */}
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {canCancel(reservation) ? (
                          <button
                            type="button"
                            onClick={() => {
                              setError("");
                              setSuccess("");
                              setSelectedReservation(
                                reservation
                              );
                            }}
                            className="inline-flex items-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 size={17} />
                            Cancel Booking
                          </button>
                        ) : (
                          <span className="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-500">
                            No actions available
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              }
            )}
          </div>
        )}

        {/* =====================================
            PAGINATION
        ===================================== */}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-6 py-5">
            <p className="text-sm text-stone-500">
              Page {pagination.page} of{" "}
              {pagination.totalPages}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={
                  loading ||
                  !pagination.hasPreviousPage
                }
                onClick={() =>
                  setPage((value) =>
                    Math.max(1, value - 1)
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg border border-stone-300 px-4 py-2.5 text-sm font-semibold text-[#321e18] hover:bg-stone-50 disabled:opacity-40"
              >
                <ChevronLeft size={17} />
                Previous
              </button>

              <button
                type="button"
                disabled={
                  loading ||
                  !pagination.hasNextPage
                }
                onClick={() =>
                  setPage((value) => value + 1)
                }
                className="inline-flex items-center gap-2 rounded-lg border border-stone-300 px-4 py-2.5 text-sm font-semibold text-[#321e18] hover:bg-stone-50 disabled:opacity-40"
              >
                Next
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* =====================================
          CANCELLATION CONFIRMATION MODAL
      ===================================== */}

      {selectedReservation && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="cancel-reservation-title"
            className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="rounded-xl bg-red-50 p-3 text-red-600">
                <AlertCircle size={26} />
              </div>

              <button
                type="button"
                disabled={cancelling}
                onClick={() =>
                  setSelectedReservation(null)
                }
                aria-label="Close"
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
              >
                <X size={20} />
              </button>
            </div>

            <h2
              id="cancel-reservation-title"
              className="mt-5 text-2xl font-extrabold text-[#321e18]"
            >
              Cancel Reservation?
            </h2>

            <p className="mt-3 text-sm leading-6 text-stone-600">
              You are about to cancel the confirmed
              reservation for{" "}
              <strong>
                {selectedReservation.customerName}
              </strong>
              .
            </p>

            <div className="mt-5 rounded-xl bg-[#f8f4ed] p-4 text-sm text-[#321e18]">
              <p className="font-bold">
                Table {selectedReservation.tableNumber}
              </p>

              <p className="mt-2">
                {formatDate(
                  selectedReservation.reservationAt
                )}{" "}
                at{" "}
                {formatTime(
                  selectedReservation.reservationAt
                )}
              </p>

              <p className="mt-1 text-stone-500">
                {selectedReservation.guestCount} guest(s)
              </p>
            </div>

            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              This action releases the reserved table.
              Existing food pre-orders are not
              automatically cancelled by the current API.
              Review related orders before proceeding.
            </div>

            <div className="mt-7 flex gap-3">
              <button
                type="button"
                disabled={cancelling}
                onClick={() =>
                  setSelectedReservation(null)
                }
                className="flex-1 rounded-xl border border-stone-300 px-4 py-3 font-semibold text-[#321e18]"
              >
                Keep Booking
              </button>

              <button
                type="button"
                disabled={cancelling}
                onClick={() =>
                  void cancelReservation()
                }
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancelling ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Trash2 size={17} />
                )}

                Cancel Booking
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
