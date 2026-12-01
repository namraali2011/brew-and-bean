"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Coffee,
  Loader2,
  RefreshCw,
  Trash2,
  X,
  Users,
} from "lucide-react";

import CustomerHeader from "@/components/customer/customer-header";

// ============================================
// CONFIGURATION
// ============================================

const BOOKING_DURATION_MINUTES = 90;
const MIN_ADVANCE_MINUTES = 30;
const MAX_ADVANCE_DAYS = 30;

// These are the tables created in File 35.
// Their UUIDs are retrieved through the
// table-availability endpoint below.
//
// No guessed UUIDs are used to create bookings.

// ============================================
// TYPES
// ============================================

interface CafeTable {
  id: string;
  tableNumber: number;
  capacity: number;
  isActive: boolean;
  isAvailable: boolean;
}

interface Reservation {
  id: string;
  tableId: string;
  tableNumber: number;
  guestCount: number;
  status: "confirmed" | "completed" | "cancelled";
  reservationAt: string;
  reservationEndAt: string;
  createdAt: string;
}

interface ApiResponse {
  success: boolean;
  error?: string;
  message?: string;
  reservation?: Reservation;
  reservations?: Reservation[];
}

interface TablesResponse {
  success: boolean;
  error?: string;
  tables?: CafeTable[];
}

// ============================================
// DATE HELPERS
// ============================================

function pakistanDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function pakistanDateTime(
  date: Date
): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

function toPakistanTimestamp(
  date: string,
  time: string
): Date | null {
  const timestamp = new Date(
    `${date}T${time}:00+05:00`
  );

  if (Number.isNaN(timestamp.getTime())) {
    return null;
  }

  const recovered = pakistanDateTime(timestamp);

  if (
    recovered.date !== date ||
    recovered.time !== time
  ) {
    return null;
  }

  return timestamp;
}

function formatBookingDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

// ============================================
// VALIDATION
// ============================================

function validateBooking(
  date: string,
  time: string,
  guests: number,
  table: CafeTable | undefined
): string | null {
  if (!date) {
    return "Please select a reservation date.";
  }

  if (!/^([01]\d|2[0-3]):(00|30)$/.test(time)) {
    return "Please select a time in 30-minute intervals.";
  }

  const bookingDate = toPakistanTimestamp(date, time);

  if (!bookingDate) {
    return "Please select a valid date and time.";
  }

  const now = Date.now();

  if (
    bookingDate.getTime() <
    now + MIN_ADVANCE_MINUTES * 60 * 1000
  ) {
    return "Please book at least 30 minutes in advance.";
  }

  if (
    bookingDate.getTime() >
    now + MAX_ADVANCE_DAYS * 24 * 60 * 60 * 1000
  ) {
    return "Reservations are limited to 30 days in advance.";
  }

  if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
    return "Please enter a valid number of guests.";
  }

  if (!table) {
    return "Please select a table.";
  }

  if (guests > table.capacity) {
    return `Table ${table.tableNumber} only seats ${table.capacity} guests.`;
  }

  return null;
}

// ============================================
// COMPONENT
// ============================================

export default function ReservationsPage() {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("18:00");
  const [guests, setGuests] = useState(2);
  const [selectedTableId, setSelectedTableId] =
    useState("");

  const [minDate, setMinDate] = useState("");
  const [maxDate, setMaxDate] = useState("");

  const [tables, setTables] = useState<CafeTable[]>([]);
  const [reservations, setReservations] =
    useState<Reservation[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [accessError, setAccessError] = useState<
    "login" | "forbidden" | null
  >(null);

  const [confirmedReservation, setConfirmedReservation] =
    useState<Reservation | null>(null);

  // Customer cancellation state. A separate message area keeps
  // cancellation feedback beside reservation history rather than
  // inside the booking form.
  const [cancelTarget, setCancelTarget] =
    useState<Reservation | null>(null);
  const [cancellingId, setCancellingId] =
    useState<string | null>(null);
  const [cancellationError, setCancellationError] = useState("");
  const [cancellationSuccess, setCancellationSuccess] = useState("");

  // ==========================================
  // INITIAL DATE
  // ==========================================

  useEffect(() => {
    const now = new Date();

    const today = pakistanDate(now);

    const maximum = pakistanDate(
      new Date(
        now.getTime() +
          MAX_ADVANCE_DAYS * 24 * 60 * 60 * 1000
      )
    );

    setDate(today);
    setMinDate(today);
    setMaxDate(maximum);
  }, []);

  // ==========================================
  // FETCH TABLES
  // ==========================================

  const loadTables = useCallback(async (): Promise<CafeTable[]> => {
    if (!date || !time) {
      return [];
    }

    const params = new URLSearchParams({
      date,
      time,
      guests: String(guests),
    });

    const response = await fetch(
      `/api/reservations/tables?${params.toString()}`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      }
    );

    const data = (await response.json()) as TablesResponse;

    if (!response.ok || !data.success) {
      throw new Error(
        data.error || "Unable to load table availability."
      );
    }

    return (data.tables ?? []).filter(
      (table) => table.isActive && table.isAvailable
    );
  }, [date, time, guests]);

  // ==========================================
  // FETCH CUSTOMER RESERVATIONS
  // ==========================================

  const loadReservations = useCallback(async () => {
    const response = await fetch(
      "/api/reservations",
      {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      }
    );

    const data =
      (await response.json()) as ApiResponse;

    if (response.status === 401) {
      setAccessError("login");
      return [];
    }

    if (response.status === 403) {
      setAccessError("forbidden");
      return [];
    }

    if (!response.ok || !data.success) {
      throw new Error(
        data.error || "Unable to load reservations."
      );
    }

    setAccessError(null);

    return data.reservations ?? [];
  }, []);

  // ==========================================
  // INITIAL LOAD
  // ==========================================

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const bookingHistory = await loadReservations();

      setReservations(bookingHistory);

      // Don't request tables when access is denied;
      // the reservation POST is customer-only.
      const availableTables = await loadTables();

      setTables(availableTables);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load booking information."
      );
    } finally {
      setLoading(false);
    }
  }, [loadReservations, loadTables]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  // ==========================================
  // TABLE FILTERING
  // ==========================================

  const suitableTables = useMemo(
    () =>
      tables
        .filter((table) => table.capacity >= guests)
        .sort((a, b) => a.tableNumber - b.tableNumber),
    [tables, guests]
  );

  const selectedTable = tables.find(
    (table) => table.id === selectedTableId
  );

  useEffect(() => {
    if (
      selectedTableId &&
      !suitableTables.some(
        (table) => table.id === selectedTableId
      )
    ) {
      setSelectedTableId("");
    }
  }, [selectedTableId, suitableTables]);

  // ==========================================
  // CREATE RESERVATION
  // ==========================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    setError("");
    setSuccess("");
    setConfirmedReservation(null);

    const validationError = validateBooking(
      date,
      time,
      guests,
      selectedTable
    );

    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        "/api/reservations",
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tableId: selectedTableId,
            date,
            time,
            guestCount: guests,
          }),
        }
      );

      const data =
        (await response.json()) as ApiResponse;

      if (response.status === 401) {
        setAccessError("login");
        return;
      }

      if (response.status === 403) {
        setAccessError("forbidden");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to create reservation."
        );
      }

      if (!data.reservation) {
        throw new Error(
          "The server did not return a reservation confirmation."
        );
      }

      setConfirmedReservation(data.reservation);
      setSuccess(
        data.message ||
          "Your reservation has been confirmed."
      );

      setSelectedTableId("");

      const bookingHistory = await loadReservations();
      setReservations(bookingHistory);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to confirm your booking."
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // REFRESH BOOKINGS
  // ==========================================

  async function refreshReservations() {
    setRefreshing(true);
    setError("");

    try {
      const bookingHistory = await loadReservations();
      setReservations(bookingHistory);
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
  // CANCEL FUTURE RESERVATION
  // ==========================================

  async function cancelReservation() {
    if (!cancelTarget || cancellingId) return;

    const target = cancelTarget;
    setCancellingId(target.id);
    setCancellationError("");
    setCancellationSuccess("");

    try {
      const response = await fetch(
        `/api/reservations/${encodeURIComponent(target.id)}/cancel`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
        }
      );

      let data: ApiResponse;
      try {
        data = (await response.json()) as ApiResponse;
      } catch {
        throw new Error("The server returned an invalid cancellation response.");
      }

      if (response.status === 401) {
        setAccessError("login");
        setCancelTarget(null);
        return;
      }

      if (response.status === 403) {
        setAccessError("forbidden");
        setCancelTarget(null);
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to cancel this reservation."
        );
      }

      setCancelTarget(null);
      setCancellationSuccess(
        data.message || "Your reservation was cancelled successfully."
      );

      // Reflect the server-confirmed cancellation immediately, even
      // if a follow-up network refresh fails.
      setReservations((current) =>
        current.map((reservation) =>
          reservation.id === target.id
            ? { ...reservation, status: "cancelled" }
            : reservation
        )
      );

      try {
        const updated = await loadReservations();
        setReservations(updated);
      } catch {
        // The local state is already updated from the success response.
      }

      // Re-check availability because the cancelled table may be free.
      try {
        const availableTables = await loadTables();
        setTables(availableTables);
      } catch {
        // Reservation cancellation still succeeded; table availability
        // will be revalidated by the server when another booking is made.
      }
    } catch (err) {
      setCancellationError(
        err instanceof Error
          ? err.message
          : "Unable to cancel your reservation."
      );
      setCancelTarget(null);
    } finally {
      setCancellingId(null);
    }
  }

  // ==========================================
  // ACCESS SCREEN
  // ==========================================

  if (!loading && accessError) {
    return (
      <main className="min-h-screen bg-[#fffaf3]">
        <CustomerHeader />

        <div className="mx-auto flex min-h-[70vh] max-w-lg items-center px-5">
          <div className="w-full rounded-3xl border border-[#e8ddcf] bg-white p-9 text-center shadow-sm">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f6e9da] text-[#a66a42]">
              <Coffee size={30} />
            </div>

            <h1 className="text-2xl font-extrabold text-[#321e18]">
              {accessError === "login"
                ? "Sign In to Reserve"
                : "Customer Access Required"}
            </h1>

            <p className="mt-4 text-sm leading-7 text-stone-600">
              {accessError === "login"
                ? "Please log in with your customer account before reserving a table."
                : "Only customer accounts can create table reservations. Staff and administrators use their management portals."}
            </p>

            <div className="mt-8 flex flex-col gap-3">
              {accessError === "login" && (
                <Link
                  href="/login"
                  className="rounded-xl bg-[#321e18] px-5 py-3.5 font-semibold text-white"
                >
                  Customer Login
                </Link>
              )}

              <Link
                href="/"
                className="rounded-xl border border-[#e8ddcf] px-5 py-3.5 font-semibold text-[#321e18]"
              >
                Return to Homepage
              </Link>
            </div>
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
      <CustomerHeader />

      {/* HERO */}
      <section className="bg-[#321e18] px-5 py-16 text-white">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/"
            className="mb-8 inline-flex items-center gap-2 text-sm text-[#e0c5ae] hover:text-white"
          >
            <ArrowLeft size={17} />
            Back to Café
          </Link>

          <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#d7a270]">
            Brew & Bean Reservations
          </p>

          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
            Reserve Your{" "}
            <span className="font-serif font-normal italic text-[#d7a270]">
              Table.
            </span>
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-7 text-[#dac8ba] sm:text-base">
            Plan your next café visit. Choose your date,
            time and preferred table, and we'll take care
            of the rest.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 lg:grid-cols-[1.15fr_0.85fr]">
        {/* BOOKING FORM */}
        <section className="h-fit rounded-3xl border border-[#e8ddcf] bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-7">
            <h2 className="text-2xl font-extrabold">
              Book a Table
            </h2>

            <p className="mt-2 text-sm text-stone-500">
              Reservations last 90 minutes. All times are
              Pakistan Standard Time (PKT).
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <AlertCircle
                size={19}
                className="mt-0.5 shrink-0"
              />
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800"
            >
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 size={19} />
                Reservation Confirmed
              </div>

              <p className="mt-2">{success}</p>

              {confirmedReservation && (
                <p className="mt-3">
                  Table {confirmedReservation.tableNumber} ·{" "}
                  {formatBookingDate(
                    confirmedReservation.reservationAt
                  )}
                </p>
              )}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-6"
          >
            {/* DATE & TIME */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="booking-date"
                  className="mb-2 block text-sm font-semibold"
                >
                  <CalendarDays
                    size={16}
                    className="mr-2 inline text-[#a66a42]"
                  />
                  Reservation Date
                </label>

                <input
                  id="booking-date"
                  type="date"
                  required
                  min={minDate}
                  max={maxDate}
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setSelectedTableId("");
                    setError("");
                  }}
                  className="w-full rounded-xl border border-[#ded1c3] bg-white px-4 py-3 outline-none focus:border-[#a66a42]"
                />
              </div>

              <div>
                <label
                  htmlFor="booking-time"
                  className="mb-2 block text-sm font-semibold"
                >
                  <Clock3
                    size={16}
                    className="mr-2 inline text-[#a66a42]"
                  />
                  Reservation Time
                </label>

                <input
                  id="booking-time"
                  type="time"
                  required
                  step={1800}
                  value={time}
                  onChange={(event) => {
                    setTime(event.target.value);
                    setSelectedTableId("");
                    setError("");
                  }}
                  className="w-full rounded-xl border border-[#ded1c3] bg-white px-4 py-3 outline-none focus:border-[#a66a42]"
                />
              </div>
            </div>

            {/* GUEST COUNT */}
            <div>
              <label
                htmlFor="guest-count"
                className="mb-2 block text-sm font-semibold"
              >
                <Users
                  size={16}
                  className="mr-2 inline text-[#a66a42]"
                />
                Number of Guests
              </label>

              <select
                id="guest-count"
                required
                value={guests}
                onChange={(event) => {
                  setGuests(Number(event.target.value));
                  setSelectedTableId("");
                }}
                className="w-full rounded-xl border border-[#ded1c3] bg-white px-4 py-3 outline-none focus:border-[#a66a42]"
              >
                {Array.from(
                  { length: 8 },
                  (_, index) => index + 1
                ).map((number) => (
                  <option
                    key={number}
                    value={number}
                  >
                    {number}{" "}
                    {number === 1 ? "Guest" : "Guests"}
                  </option>
                ))}
              </select>
            </div>

            {/* TABLE SELECTION */}
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold">
                  Choose Your Table
                </h3>

                <span className="text-xs text-stone-500">
                  {suitableTables.length} suitable tables
                </span>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-3 rounded-xl bg-[#f8f4ed] p-10 text-sm text-stone-600">
                  <Loader2
                    size={20}
                    className="animate-spin"
                  />
                  Loading tables...
                </div>
              ) : suitableTables.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  No suitable tables are available in the
                  current table configuration.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {suitableTables.map((table) => {
                    const selected =
                      selectedTableId === table.id;

                    return (
                      <button
                        key={table.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setSelectedTableId(table.id);
                          setError("");
                        }}
                        className={`rounded-2xl border p-4 text-left transition ${
                          selected
                            ? "border-[#321e18] bg-[#f3e7d8] ring-2 ring-[#321e18]/10"
                            : "border-[#e8ddcf] bg-white hover:bg-[#f8f4ed]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Coffee
                            size={22}
                            className="text-[#a66a42]"
                          />

                          {selected && (
                            <CheckCircle2
                              size={18}
                              className="text-[#321e18]"
                            />
                          )}
                        </div>

                        <p className="mt-4 text-sm font-extrabold">
                          Table {table.tableNumber}
                        </p>

                        <p className="mt-1 text-xs text-stone-500">
                          {table.capacity} seats
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="mt-3 text-xs leading-5 text-stone-500">
                Tables shown here have sufficient seating
                capacity. Final availability is checked by
                NeonDB when you confirm your reservation.
              </p>
            </div>

            {/* BOOKING SUMMARY */}
            <div className="rounded-2xl bg-[#f8f4ed] p-5">
              <h3 className="mb-4 font-bold">
                Reservation Summary
              </h3>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-stone-500">Date</span>
                  <strong>{date || "Not selected"}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-stone-500">Time</span>
                  <strong>{time || "Not selected"} PKT</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-stone-500">Guests</span>
                  <strong>{guests}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-stone-500">Table</span>
                  <strong>
                    {selectedTable
                      ? `Table ${selectedTable.tableNumber}`
                      : "Not selected"}
                  </strong>
                </div>

                <div className="flex justify-between gap-3 border-t border-[#e2d5c8] pt-3">
                  <span className="text-stone-500">
                    Duration
                  </span>
                  <strong>
                    {BOOKING_DURATION_MINUTES} minutes
                  </strong>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                saving ||
                loading ||
                !date ||
                !selectedTableId
              }
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#321e18] px-5 py-4 font-bold text-white transition hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2
                    size={19}
                    className="animate-spin"
                  />
                  Confirming Reservation...
                </>
              ) : (
                <>
                  <CalendarDays size={19} />
                  Confirm Reservation
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>
        </section>

        {/* RESERVATION HISTORY */}
        <section className="h-fit rounded-3xl border border-[#e8ddcf] bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold">
                My Reservations
              </h2>

              <p className="mt-2 text-sm text-stone-500">
                Your recent table bookings
              </p>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refreshReservations()}
              aria-label="Refresh reservations"
              className="rounded-xl bg-[#f8f4ed] p-3 text-[#321e18] hover:bg-[#eadccb] disabled:opacity-50"
            >
              <RefreshCw
                size={19}
                className={
                  refreshing ? "animate-spin" : ""
                }
              />
            </button>
          </div>

          {cancellationError && (
            <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{cancellationError}</span>
            </div>
          )}

          {cancellationSuccess && (
            <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
              <span>{cancellationSuccess}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-3 py-12">
              <Loader2
                size={21}
                className="animate-spin text-[#a66a42]"
              />
              <span className="text-sm text-stone-500">
                Loading reservations...
              </span>
            </div>
          ) : reservations.length === 0 ? (
            <div className="rounded-2xl bg-[#f8f4ed] px-5 py-12 text-center">
              <CalendarDays
                size={34}
                className="mx-auto text-[#b38a69]"
              />

              <p className="mt-4 font-bold">
                No Reservations Yet
              </p>

              <p className="mt-2 text-sm text-stone-500">
                Your confirmed table bookings will appear
                here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {reservations.map((reservation) => (
                <div
                  key={reservation.id}
                  className="rounded-2xl border border-[#e8ddcf] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold">
                        Table {reservation.tableNumber}
                      </h3>

                      <p className="mt-2 text-xs text-stone-500">
                        {formatBookingDate(
                          reservation.reservationAt
                        )}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize ${
                        reservation.status === "confirmed"
                          ? "bg-emerald-50 text-emerald-700"
                          : reservation.status === "cancelled"
                            ? "bg-red-50 text-red-700"
                            : "bg-blue-50 text-blue-700"
                      }`}
                    >
                      {reservation.status}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-stone-600">
                    <span className="flex items-center gap-2">
                      <Users size={15} />
                      {reservation.guestCount} guests
                    </span>

                    <span>90 minutes</span>
                  </div>

                  {reservation.status === "confirmed" &&
                    new Date(reservation.reservationAt).getTime() > Date.now() && (
                      <div className="mt-4 border-t border-[#eee4da] pt-4">
                        <button
                          type="button"
                          disabled={!!cancellingId}
                          onClick={() => {
                            setCancellationError("");
                            setCancellationSuccess("");
                            setCancelTarget(reservation);
                          }}
                          className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 size={16} />
                          Cancel Reservation
                        </button>
                      </div>
                    )}
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 rounded-xl bg-[#f8f4ed] p-4 text-xs leading-6 text-stone-600">
            You can cancel a future reservation here. If you have a
            pending or confirmed food order linked to the booking,
            the reservation cannot be cancelled until that order
            has been cancelled by authorised staff.
          </div>
        </section>
      </div>

      {/* Cancellation confirmation dialog */}
      {cancelTarget && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-cancel-title"
            aria-describedby="customer-cancel-description"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700">
                <Trash2 size={22} />
              </div>
              <button
                type="button"
                aria-label="Close confirmation"
                disabled={!!cancellingId}
                onClick={() => setCancelTarget(null)}
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <h2 id="customer-cancel-title" className="mt-5 text-xl font-extrabold text-[#321e18]">
              Cancel this reservation?
            </h2>
            <p id="customer-cancel-description" className="mt-3 text-sm leading-6 text-stone-600">
              Table {cancelTarget.tableNumber} for {cancelTarget.guestCount} guests
              {" · "}{formatBookingDate(cancelTarget.reservationAt)} PKT.
              This cancellation cannot be undone. If you have an active
              food pre-order, cancel that order through the café staff first.
            </p>

            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                disabled={!!cancellingId}
                className="flex-1 rounded-xl border border-[#e8ddcf] px-4 py-3 text-sm font-bold text-[#321e18] hover:bg-[#f8f4ed] disabled:opacity-50"
              >
                Keep Reservation
              </button>
              <button
                type="button"
                onClick={() => void cancelReservation()}
                disabled={!!cancellingId}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-3 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                {cancellingId ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} />}
                {cancellingId ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}