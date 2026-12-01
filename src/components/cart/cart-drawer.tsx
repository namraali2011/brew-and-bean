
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

type Reservation = {
  id: string;
  tableNumber: number;
  guestCount: number;
  status: "confirmed" | "completed" | "cancelled";
  reservationAt: string;
  reservationEndAt: string;
};

interface ReservationsResponse {
  success: boolean;
  reservations?: Reservation[];
  error?: string;
}

interface OrderResponse {
  success: boolean;
  code?: string;
  error?: string;
  message?: string;
  order?: {
    id: string;
    status: string;
    total: number;
  };
  reservation?: {
    id: string;
    tableNumber: number;
    reservationAt: string;
    reservationEndAt: string;
  };
}

type CheckoutMode = "normal" | "preorder";

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getCheckoutMode(
  reservation: Reservation
): CheckoutMode {
  const startsAt = new Date(
    reservation.reservationAt
  ).getTime();

  const orderingOpens =
    startsAt - 30 * 60 * 1000;

  return Date.now() < orderingOpens
    ? "preorder"
    : "normal";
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
  const [checkingBooking, setCheckingBooking] =
    useState(false);

  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");

  const [reservation, setReservation] =
    useState<Reservation | null>(null);

  const [reservationChecked, setReservationChecked] =
    useState(false);

  const [completedOrder, setCompletedOrder] =
    useState<{
      id: string;
      total: number;
      isPreOrder: boolean;
      reservation: Reservation | null;
    } | null>(null);

  // ==========================================
  // LOAD CUSTOMER RESERVATION
  // ==========================================

  const loadReservation = useCallback(async () => {
    setCheckingBooking(true);
    setReservationChecked(false);

    try {
      const response = await fetch(
        "/api/reservations?status=confirmed",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      if (response.status === 401 ||
          response.status === 403) {
        setReservation(null);
        return;
      }

      const data =
        (await response.json()) as ReservationsResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            "Unable to check your reservations."
        );
      }

      const now = Date.now();

      const eligible = (data.reservations ?? [])
        .filter(
          (booking) =>
            booking.status === "confirmed" &&
            new Date(
              booking.reservationEndAt
            ).getTime() > now
        )
        .sort(
          (a, b) =>
            new Date(
              a.reservationAt
            ).getTime() -
            new Date(
              b.reservationAt
            ).getTime()
        );

      setReservation(eligible[0] ?? null);
    } catch {
      setReservation(null);
      // The server still validates reservations
      // when an order is submitted.
    } finally {
      setCheckingBooking(false);
      setReservationChecked(true);
    }
  }, []);

  // Refresh booking whenever the cart opens.
  useEffect(() => {
    if (!isCartOpen) return;

    void loadReservation();
  }, [isCartOpen, loadReservation]);

  // ==========================================
  // SCROLL LOCK
  // ==========================================

  useEffect(() => {
    if (!isCartOpen) return;

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow =
        previousOverflow;
    };
  }, [isCartOpen]);

  // ==========================================
  // ESCAPE TO CLOSE
  // ==========================================

  useEffect(() => {
    if (!isCartOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !loading
      ) {
        closeCart();
      }
    }

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [isCartOpen, loading, closeCart]);

  // ==========================================
  // CHECKOUT
  // ==========================================

  async function placeOrder() {
    if (
      loading ||
      !isReady ||
      items.length === 0
    ) {
      return;
    }

    setLoading(true);
    setError("");
    setErrorCode("");
    setCompletedOrder(null);

    try {
      const response = await fetch(
        "/api/orders",
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            items: getCheckoutItems(),
          }),
        }
      );

      let result: OrderResponse;

      try {
        result =
          (await response.json()) as OrderResponse;
      } catch {
        throw new Error(
          "The server returned an invalid response."
        );
      }

      // Guests need customer authentication.
      if (response.status === 401) {
        closeCart();
        router.push("/login");
        return;
      }

      // Customer has no reservation.
      if (
        result.code === "RESERVATION_REQUIRED"
      ) {
        setReservation(null);
        setErrorCode("RESERVATION_REQUIRED");
        setError(
          result.error ||
            "Please reserve a table before ordering."
        );
        return;
      }

      // This code is returned by the old API
      // if future pre-orders have not yet
      // been enabled on the server.
      if (
        result.code ===
        "RESERVATION_NOT_YET_ACTIVE"
      ) {
        setErrorCode(
          "RESERVATION_NOT_YET_ACTIVE"
        );
        setError(
          "Your table is already reserved, but advance pre-orders are not yet enabled on the server."
        );
        return;
      }

      if (response.status === 403) {
        setErrorCode("ACCESS_DENIED");
        setError(
          result.error ||
            "Customer access is required to order."
        );
        return;
      }

      if (!response.ok || !result.success) {
        setErrorCode(
          result.code || "ORDER_FAILED"
        );
        setError(
          result.error ||
            "Unable to place your order."
        );
        return;
      }

      if (!result.order?.id) {
        setErrorCode("ORDER_UNCONFIRMED");
        setError(
          "Order confirmation was not returned. Check My Orders before trying again."
        );
        return;
      }

      const chosenReservation = reservation;

      const isPreOrder = chosenReservation
        ? getCheckoutMode(
            chosenReservation
          ) === "preorder"
        : result.reservation
          ? Date.now() <
            new Date(
              result.reservation.reservationAt
            ).getTime() - 30 * 60 * 1000
          : false;

      clearCart();

      setCompletedOrder({
        id: result.order.id,
        total: result.order.total,
        isPreOrder,
        reservation: chosenReservation,
      });

      router.refresh();
    } catch (err) {
      setErrorCode("NETWORK_ERROR");
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

  function handleClose() {
    if (loading) return;

    closeCart();
    setError("");
    setErrorCode("");
    setCompletedOrder(null);
  }

  function goToReservations() {
    closeCart();
    router.push("/reservations");
  }

  function goToOrders() {
    closeCart();
    router.push("/orders");
  }

  // ==========================================
  // DISPLAY STATE
  // ==========================================

  if (!isCartOpen) return null;

  const checkoutMode = reservation
    ? getCheckoutMode(reservation)
    : "normal";

  const orderingOpensAt = reservation
    ? new Date(
        new Date(
          reservation.reservationAt
        ).getTime() -
          30 * 60 * 1000
      ).toISOString()
    : null;

  const needsReservation =
    errorCode === "RESERVATION_REQUIRED" ||
    (
      reservationChecked &&
      !reservation &&
      errorCode !== "ACCESS_DENIED"
    );

  return (
    <div className="fixed inset-0 z-[200]">
      {/* BACKDROP */}
      <button
        type="button"
        aria-label="Close shopping cart"
        disabled={loading}
        onClick={handleClose}
        className="absolute inset-0 h-full w-full bg-black/60 backdrop-blur-[3px]"
      />

      {/* CART PANEL */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-[#fffdf9] shadow-2xl"
      >
        {/* HEADER */}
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
            className="rounded-full p-2 text-stone-600 hover:bg-stone-100 disabled:opacity-50"
          >
            <X size={22} />
          </button>
        </div>

        {/* SUCCESS SCREEN */}
        {completedOrder ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-8 py-8 text-center">
            <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2
                size={42}
                className="text-emerald-600"
              />
            </div>

            <h3 className="text-2xl font-extrabold text-[#321e18]">
              {completedOrder.isPreOrder
                ? "Pre-Order Placed!"
                : "Order Placed!"}
            </h3>

            <p className="mt-3 text-sm leading-6 text-stone-600">
              {completedOrder.isPreOrder
                ? "Your advance food order has been submitted for your upcoming café visit. It is awaiting staff confirmation."
                : "Your order has been received and is awaiting confirmation by our café staff."}
            </p>

            {completedOrder.reservation && (
              <div className="mt-5 w-full rounded-xl border border-[#e9dfd1] bg-[#f8f4ed] p-4 text-left">
                <div className="mb-2 flex items-center gap-2 font-bold text-[#321e18]">
                  <CalendarDays size={17} />
                  Reservation
                </div>

                <p className="text-sm text-stone-600">
                  Table{" "}
                  {
                    completedOrder.reservation
                      .tableNumber
                  }
                </p>

                <p className="mt-1 text-sm text-stone-600">
                  {formatDateTime(
                    completedOrder.reservation
                      .reservationAt
                  )}
                </p>
              </div>
            )}

            <div className="mt-6 w-full rounded-2xl bg-[#f8f4ed] p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Order Reference
              </p>

              <p className="mt-2 break-all text-sm font-bold text-[#321e18]">
                {completedOrder.id}
              </p>

              <p className="mt-4 text-xl font-extrabold text-[#a66a42]">
                {formatCartPrice(
                  completedOrder.total
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={goToOrders}
              className="mt-7 w-full rounded-xl bg-[#321e18] px-5 py-4 font-bold text-white hover:bg-[#503428]"
            >
              View My Orders
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="mt-3 w-full rounded-xl border border-[#e9dfd1] px-5 py-3.5 font-semibold text-[#321e18]"
            >
              Continue Browsing
            </button>
          </div>
        ) : (
          <>
            {/* CART CONTENT */}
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
                    {/* IMAGE */}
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

                    {/* DETAILS */}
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
                            removeItem(
                              item.menuItemId
                            )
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
                        <div className="inline-flex items-center rounded-lg border border-stone-200">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name} quantity`}
                            disabled={loading}
                            onClick={() =>
                              decreaseQuantity(
                                item.menuItemId
                              )
                            }
                            className="p-2 hover:bg-stone-100 disabled:opacity-50"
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
                              increaseQuantity(
                                item.menuItemId
                              )
                            }
                            className="p-2 hover:bg-stone-100 disabled:opacity-50"
                          >
                            <Plus size={15} />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-[#321e18]">
                          {formatCartPrice(
                            item.price *
                              item.quantity
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* CHECKOUT */}
            {items.length > 0 && (
              <div className="max-h-[55vh] overflow-y-auto border-t border-[#e9dfd1] bg-white px-6 py-5">
                {/* ERROR MESSAGE */}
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

                {/* RESERVATION STATUS */}
                {checkingBooking ? (
                  <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#f8f4ed] p-4 text-sm text-stone-600">
                    <Loader2
                      size={18}
                      className="animate-spin"
                    />
                    Checking your reservation...
                  </div>
                ) : reservation ? (
                  <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                      <CheckCircle2 size={18} />
                      Confirmed Table Reservation
                    </div>

                    <p className="mt-2 text-sm text-emerald-900">
                      Table {reservation.tableNumber}
                      {" · "}
                      {formatDateTime(
                        reservation.reservationAt
                      )}
                    </p>

                    {checkoutMode === "preorder" ? (
                      <p className="mt-2 text-xs leading-5 text-emerald-800">
                        Your visit is scheduled for a
                        future time. You can place a
                        food pre-order now.
                      </p>
                    ) : (
                      <p className="mt-2 text-xs leading-5 text-emerald-800">
                        Your reservation is within the
                        ordering window.
                      </p>
                    )}

                    {orderingOpensAt &&
                      checkoutMode === "preorder" && (
                        <p className="mt-2 text-xs text-emerald-800">
                          Regular ordering opens{" "}
                          {formatDateTime(
                            orderingOpensAt
                          )}.
                        </p>
                      )}
                  </div>
                ) : reservationChecked ? (
                  <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                      <CalendarDays size={18} />
                      No Eligible Reservation Found
                    </div>

                    <p className="mt-2 text-xs leading-5 text-amber-800">
                      Reserve a table before placing
                      your food order.
                    </p>
                  </div>
                ) : null}

                {/* RESERVATION BUTTON */}
                {needsReservation && (
                  <button
                    type="button"
                    onClick={goToReservations}
                    className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#a66a42] bg-[#f8f4ed] px-5 py-3.5 text-sm font-bold text-[#6b442d] hover:bg-[#efe0cb]"
                  >
                    <CalendarDays size={18} />
                    Reserve a Table
                    <ArrowRight size={17} />
                  </button>
                )}

                {/* SUBTOTAL */}
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-600">
                    Estimated Subtotal
                  </span>

                  <span className="text-2xl font-extrabold text-[#321e18]">
                    {formatCartPrice(subtotal)}
                  </span>
                </div>

                <p className="mt-2 text-xs leading-5 text-stone-500">
                  Final prices, items and reservation
                  eligibility are verified securely
                  during checkout.
                </p>

                {/* PLACE ORDER / PRE-ORDER */}
                <button
                  type="button"
                  disabled={
                    loading ||
                    checkingBooking ||
                    !isReady
                  }
                  onClick={() =>
                    void placeOrder()
                  }
                  className="mt-5 flex w-full items-center justify-center gap-3 rounded-xl bg-[#321e18] px-5 py-4 font-bold text-white transition hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2
                        size={19}
                        className="animate-spin"
                      />
                      Processing Order...
                    </>
                  ) : checkoutMode === "preorder" &&
                    reservation ? (
                    <>
                      <Clock3 size={19} />
                      Pre-Order for My Reservation
                      <ArrowRight size={19} />
                    </>
                  ) : (
                    <>
                      <ShoppingBag size={19} />
                      Place Order
                      <ArrowRight size={19} />
                    </>
                  )}
                </button>

                {/* REFRESH RESERVATION */}
                <button
                  type="button"
                  disabled={checkingBooking || loading}
                  onClick={() =>
                    void loadReservation()
                  }
                  className="mt-3 flex w-full items-center justify-center gap-2 text-xs font-semibold text-stone-500 hover:text-[#321e18] disabled:opacity-50"
                >
                  <RefreshCw size={14} />
                  Refresh Reservation Status
                </button>

                <p className="mt-3 text-center text-xs text-stone-500">
                  Customer login and a confirmed
                  table reservation are required.
                </p>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
