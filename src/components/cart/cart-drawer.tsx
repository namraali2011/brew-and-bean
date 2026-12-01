"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  X,
  Plus,
  Minus,
  Trash2,
  Loader2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Coffee,
  CalendarDays,
  Clock3,
  RefreshCw,
} from "lucide-react";

import {
  useCart,
  formatCartPrice,
} from "@/components/cart/cart-provider";

interface Reservation {
  id: string;
  tableNumber: number;
  reservationAt: string;
  reservationEndAt: string;
  status: string;
}

interface ReservationsResponse {
  success: boolean;
  reservations?: Reservation[];
  error?: string;
}

function formatBookingTime(timestamp: string): string {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

interface OrderResponse {
  success: boolean;
  message?: string;
  error?: string;
  code?: string;
  isPreOrder?: boolean;
  reservation?: {
    id: string;
    tableNumber: number;
    reservationAt: string;
    reservationEndAt: string;
  };
  order?: {
    id: string;
    status: string;
    total: number;
  };
}

export default function CartDrawer() {
  const router = useRouter();

  const {
    items,
    isReady,
    isCartOpen,
    closeCart,
    itemCount,
    subtotal,
    increaseQuantity,
    decreaseQuantity,
    removeItem,
    clearCart,
    getCheckoutItems,
  } = useCart();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reservationRequired, setReservationRequired] = useState(false);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [selectedReservationId, setSelectedReservationId] = useState("");
  const reservation = reservations.find((item) => item.id === selectedReservationId) ?? null;
  const [checkingBooking, setCheckingBooking] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [completedOrder, setCompletedOrder] = useState<{
    id: string;
    total: number;
    isPreOrder: boolean;
    booking: Reservation | null;
  } | null>(null);

  const loadReservation = useCallback(async () => {
    setCheckingBooking(true);
    setBookingError("");
    try {
      const response = await fetch("/api/reservations?status=confirmed", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401 || response.status === 403) {
        setReservations([]);
        setSelectedReservationId("");
        return;
      }
      const data = (await response.json()) as ReservationsResponse;
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to check your booking.");
      }
      const now = Date.now();
      const relevant = (data.reservations ?? [])
        .filter((r) =>
          r.status === "confirmed" &&
          new Date(r.reservationEndAt).getTime() > now
        )
        .sort((a, b) =>
          new Date(a.reservationAt).getTime() -
          new Date(b.reservationAt).getTime()
        );
      setReservations(relevant);
      setSelectedReservationId((previous) => {
        if (relevant.some((item) => item.id === previous)) return previous;
        return relevant.length === 1 ? relevant[0].id : "";
      });
    } catch {
      setBookingError("Could not check your reservations. You can retry or attempt checkout.");
      setReservations([]);
      setSelectedReservationId("");
    } finally {
      setCheckingBooking(false);
    }
  }, []);

  useEffect(() => {
    if (isCartOpen) void loadReservation();
  }, [isCartOpen, loadReservation]);

  // Lock page scrolling while the drawer is open.
  useEffect(() => {
    if (!isCartOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isCartOpen]);

  // Close on Escape.
  useEffect(() => {
    if (!isCartOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) {
        closeCart();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCartOpen, loading, closeCart]);

  async function placeOrder() {
    if (loading || !isReady || items.length === 0) return;
    if (!reservation) {
      setError(reservations.length > 0
        ? "Please select the table reservation for this food order."
        : "You need a confirmed upcoming or active reservation before checkout.");
      setReservationRequired(reservations.length === 0);
      return;
    }

    setLoading(true);
    setError("");
    setReservationRequired(false);
    setCompletedOrder(null);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reservationId: reservation.id,
          items: getCheckoutItems(),
        }),
      });

      let result: OrderResponse;

      try {
        result = (await response.json()) as OrderResponse;
      } catch {
        throw new Error(
          "The server returned an invalid response."
        );
      }

      // Guests can add products to the cart.
      // Authentication is required only at checkout.
      if (response.status === 401) {
        closeCart();
        router.push("/login");
        return;
      }

      // A signed-in customer may need a reservation.
      // Keep cart items intact and show a booking action.
      if (
        response.status === 403 &&
        result.code === "RESERVATION_REQUIRED"
      ) {
        setReservationRequired(true);
        setReservations([]);
        setSelectedReservationId("");
        setError(
          result.error ||
            "Please reserve a table before placing your order."
        );
        return;
      }

      if (result.code === "RESERVATION_INVALID" || result.code === "RESERVATION_NOT_YET_ACTIVE") {
        void loadReservation();
        setError(result.error || "Your reservation has not started yet.");
        return;
      }

      if (response.status === 403) {
        throw new Error(
          result.error ||
            "Only customer accounts can place orders. Please use Customer Login."
        );
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to place your order."
        );
      }

      if (!result.order?.id) {
        throw new Error(
          "Order confirmation was not returned by the server. Check your order history before trying again."
        );
      }

      const booking = result.reservation
        ? {
            id: result.reservation.id,
            tableNumber: result.reservation.tableNumber,
            reservationAt: result.reservation.reservationAt,
            reservationEndAt: result.reservation.reservationEndAt,
            status: "confirmed",
          }
        : reservation;
      const confirmedOrder = {
        id: result.order.id,
        total: result.order.total,
        isPreOrder: result.isPreOrder === true,
        booking,
      };

      clearCart();
      setCompletedOrder(confirmedOrder);

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    if (loading) return;

    closeCart();
    setError("");
    setReservationRequired(false);
    setCompletedOrder(null);
  }

  function goToReservations() {
    if (loading) return;
    // Cart contents stay in CartProvider while navigating.
    handleClose();
    router.push("/reservations");
  }

  if (!isCartOpen) return null;

  return (
    <div className="fixed inset-0 z-[200]">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close shopping cart"
        disabled={loading}
        onClick={handleClose}
        className="absolute inset-0 h-full w-full bg-black/60 backdrop-blur-[3px]"
      />

      {/* Cart panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-[#fffdf9] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e9dfd1] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#321e18] text-white">
              <ShoppingBag size={21} />
            </div>

            <div>
              <h2
                id="cart-title"
                className="text-xl font-extrabold text-[#321e18]"
              >
                Your Cart
              </h2>

              <p className="text-xs text-stone-500">
                {itemCount}{" "}
                {itemCount === 1 ? "item" : "items"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            aria-label="Close cart"
            className="rounded-full p-2 text-stone-600 transition hover:bg-stone-100 disabled:opacity-50"
          >
            <X size={22} />
          </button>
        </div>

        {/* Successful order */}
        {completedOrder ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2
                size={42}
                className="text-emerald-600"
              />
            </div>

            <h3 className="text-2xl font-extrabold text-[#321e18]">
              {completedOrder.isPreOrder ? "Pre-Order Placed!" : "Order Placed!"}
            </h3>

            <p className="mt-3 text-sm leading-6 text-stone-600">
              {completedOrder.isPreOrder
                ? "Your advance order has been submitted for your upcoming visit and is awaiting staff confirmation."
                : "Your order has been received and is awaiting confirmation by our café staff."}
            </p>

            {completedOrder.booking && (
              <div className="mt-5 w-full rounded-xl border border-[#e9dfd1] p-4 text-left">
                <p className="font-bold text-[#321e18]">Table {completedOrder.booking.tableNumber}</p>
                <p className="mt-1 text-sm text-stone-600">
                  {formatBookingTime(completedOrder.booking.reservationAt)} PKT
                </p>
              </div>
            )}

            <div className="mt-7 w-full rounded-2xl bg-[#f8f4ed] p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Order Reference
              </p>

              <p className="mt-2 break-all text-sm font-bold text-[#321e18]">
                {completedOrder.id}
              </p>

              <p className="mt-4 text-xl font-extrabold text-[#a66a42]">
                {formatCartPrice(completedOrder.total)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="mt-8 w-full rounded-xl bg-[#321e18] px-5 py-4 font-bold text-white transition hover:bg-[#503428]"
            >
              Continue Browsing
            </button>
          </div>
        ) : (
          <>
            {/* Cart contents */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="mb-5 rounded-full bg-[#f8f4ed] p-6">
                    <Coffee
                      size={40}
                      className="text-[#a66a42]"
                    />
                  </div>

                  <h3 className="text-xl font-bold text-[#321e18]">
                    Your Cart Is Empty
                  </h3>

                  <p className="mt-3 max-w-xs text-sm leading-6 text-stone-500">
                    Discover our freshly brewed coffee,
                    sandwiches, and desserts.
                  </p>

                  <button
                    type="button"
                    onClick={handleClose}
                    className="mt-7 rounded-xl bg-[#321e18] px-6 py-3 font-semibold text-white"
                  >
                    Explore Menu
                  </button>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.menuItemId}
                    className="flex gap-4 border-b border-[#eee6db] pb-5"
                  >
                    {/* Product image */}
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#f8f4ed]">
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <Coffee
                            size={28}
                            className="text-[#a66a42]"
                          />
                        </div>
                      )}
                    </div>

                    {/* Product details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-2 text-sm font-bold text-[#321e18]">
                          {item.name}
                        </h3>

                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          disabled={loading}
                          onClick={() =>
                            removeItem(item.menuItemId)
                          }
                          className="shrink-0 rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>

                      <p className="mt-2 text-sm font-bold text-[#a66a42]">
                        {formatCartPrice(item.price)}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        {/* Quantity */}
                        <div className="inline-flex items-center rounded-lg border border-stone-200">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name} quantity`}
                            disabled={loading}
                            onClick={() =>
                              decreaseQuantity(item.menuItemId)
                            }
                            className="p-2 transition hover:bg-stone-100 disabled:opacity-50"
                          >
                            <Minus size={15} />
                          </button>

                          <span className="min-w-8 text-center text-sm font-bold">
                            {item.quantity}
                          </span>

                          <button
                            type="button"
                            aria-label={`Increase ${item.name} quantity`}
                            disabled={
                              loading ||
                              item.quantity >= 20
                            }
                            onClick={() =>
                              increaseQuantity(item.menuItemId)
                            }
                            className="p-2 transition hover:bg-stone-100 disabled:opacity-50"
                          >
                            <Plus size={15} />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-[#321e18]">
                          {formatCartPrice(
                            item.price * item.quantity
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Checkout footer */}
            {items.length > 0 && (
              <div className="border-t border-[#e9dfd1] bg-white px-6 py-6">
                {error && (
                  <div
                    role="alert"
                    className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    <AlertCircle
                      size={18}
                      className="mt-0.5 shrink-0"
                    />
                    <span>{error}</span>
                  </div>
                )}

                {checkingBooking ? (
                  <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#f8f4ed] p-3 text-sm text-stone-600">
                    <Loader2 size={16} className="animate-spin" /> Checking your reservations...
                  </div>
                ) : reservations.length > 0 ? (
                  <div className="mb-4 rounded-xl border border-[#e7d5c2] bg-[#fbf5ed] p-4 text-sm text-[#321e18]">
                    <label htmlFor="cart-reservation" className="mb-2 flex items-center gap-2 font-bold">
                      <CalendarDays size={17} /> Select your table reservation
                    </label>
                    <select
                      id="cart-reservation"
                      value={selectedReservationId}
                      disabled={loading}
                      onChange={(event) => {
                        setSelectedReservationId(event.target.value);
                        setError("");
                      }}
                      className="w-full rounded-xl border border-[#d9c4ad] bg-white px-3 py-3 text-sm text-[#321e18] outline-none focus:border-[#a66a42] disabled:opacity-60"
                    >
                      <option value="" disabled>Choose the date and table for this order</option>
                      {reservations.map((booking) => (
                        <option key={booking.id} value={booking.id}>
                          Table {booking.tableNumber} — {formatBookingTime(booking.reservationAt)} PKT
                        </option>
                      ))}
                    </select>
                    {reservation ? (
                      <div className="mt-3 rounded-lg bg-white/70 p-3">
                        <p className="flex items-center gap-2 font-bold text-emerald-800"><CheckCircle2 size={16} /> Selected: Table {reservation.tableNumber}</p>
                        <p className="mt-1 text-xs text-stone-600">{formatBookingTime(reservation.reservationAt)} PKT</p>
                        <p className="mt-2 text-xs text-stone-600">
                          {Date.now() < new Date(reservation.reservationAt).getTime() - 30 * 60000
                            ? "Advance food pre-order for this selected visit."
                            : "Food order for your selected visit."}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-amber-800">Choose one of your {reservations.length} eligible reservations before checkout.</p>
                    )}
                  </div>
                ) : bookingError ? (
                  <p role="status" className="mb-3 text-xs text-amber-700">{bookingError}</p>
                ) : (
                  <p className="mb-3 text-xs text-stone-500">No confirmed future or active reservations found.</p>
                )}

                {reservationRequired && (
                  <div className="mb-5 rounded-2xl border border-[#e8ddcf] bg-[#f8f4ed] p-4">
                    <div className="flex items-start gap-3">
                      <CalendarDays
                        size={21}
                        className="mt-0.5 shrink-0 text-[#a66a42]"
                      />
                      <div>
                        <p className="font-bold text-[#321e18]">
                          Table reservation required
                        </p>
                        <p className="mt-1 text-xs leading-5 text-stone-600">
                          A confirmed current or future reservation is required.
                          Your cart will remain saved while you book.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={goToReservations}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#a66a42] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#8c5532] disabled:opacity-50"
                    >
                      <CalendarDays size={18} />
                      Reserve a Table
                      <ArrowRight size={17} />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-600">
                    Estimated Subtotal
                  </span>

                  <span className="text-2xl font-extrabold text-[#321e18]">
                    {formatCartPrice(subtotal)}
                  </span>
                </div>

                <p className="mt-2 text-xs leading-5 text-stone-500">
                  Final prices and product availability
                  are verified during checkout.
                </p>

                <button
                  type="button"
                  disabled={loading || checkingBooking || !isReady || !reservation}
                  onClick={() => void placeOrder()}
                  className="mt-5 flex w-full items-center justify-center gap-3 rounded-xl bg-[#321e18] px-5 py-4 font-bold text-white transition hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2
                        size={19}
                        className="animate-spin"
                      />
                      Placing Order...
                    </>
                  ) : (
                    <>
                      {reservation &&
                      Date.now() < new Date(reservation.reservationAt).getTime() - 30 * 60000
                        ? <Clock3 size={19} />
                        : <ShoppingBag size={19} />}
                      {reservation &&
                      Date.now() < new Date(reservation.reservationAt).getTime() - 30 * 60000
                        ? "Pre-Order for My Reservation"
                        : "Place Order"}
                      <ArrowRight size={19} />
                    </>
                  )}
                </button>

                <button type="button" disabled={loading || checkingBooking}
                  onClick={() => void loadReservation()}
                  className="mt-3 flex w-full items-center justify-center gap-2 text-xs font-semibold text-stone-500 hover:text-[#321e18] disabled:opacity-50">
                  <RefreshCw size={14} /> Refresh Reservation Status
                </button>
                <p className="mt-3 text-center text-xs text-stone-500">
                  Select a confirmed reservation before placing an order.
                </p>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}