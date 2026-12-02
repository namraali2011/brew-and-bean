"use client";

import {
  useEffect,
  useState,
  useCallback,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Coffee,
  ShoppingBag,
  UserRound,
  LogIn,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ClipboardList,
  CalendarCheck2,
  ShieldCheck,
  Loader2,
  UserPlus,
  Gift,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";
import { useCart } from "@/components/cart/cart-provider";

// ============================================
// TYPES
// ============================================

type AccountType =
  | "guest"
  | "customer"
  | "admin"
  | "staff"
  | "inactive_staff";

interface AccountResponse {
  success: boolean;
  accountType?: AccountType;
  destination?: string;
  error?: string;
  user?: {
    id: string;
    name: string;
    email: string;
  };
}

// ============================================
// COMPONENT
// ============================================

export default function CustomerHeader() {
  const router = useRouter();

  const { data: session, isPending } =
    authClient.useSession();

  const {
    itemCount,
    isReady,
    openCart,
  } = useCart();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [accountType, setAccountType] =
    useState<AccountType>("guest");

  const [accountLoading, setAccountLoading] =
    useState(true);

  const [loggingOut, setLoggingOut] =
    useState(false);

  const [error, setError] = useState("");

  const [accountName, setAccountName] = useState("");

  // ==========================================
  // VERIFY ACCOUNT TYPE
  // ==========================================

  const loadAccount = useCallback(
    async (signal?: AbortSignal) => {
      if (!session?.user) {
        setAccountType("guest");
        setAccountName("");
        setAccountLoading(false);
        return;
      }

      setAccountLoading(true);
      setError("");

      try {
        const response = await fetch(
          "/api/auth-destination",
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal,
          }
        );

        const data =
          (await response.json()) as AccountResponse;

        if (signal?.aborted) return;

        if (
          response.status === 403 &&
          data.accountType === "inactive_staff"
        ) {
          setAccountType("inactive_staff");
          setAccountName("");
          return;
        }

        if (
          response.status === 401
        ) {
          setAccountType("guest");
          setAccountName("");
          return;
        }

        if (
          !response.ok ||
          !data.success ||
          !data.accountType
        ) {
          throw new Error(
            data.error || "Unable to verify account."
          );
        }

        setAccountType(data.accountType);

        setAccountName(
          data.user?.name ||
            session.user.name ||
            ""
        );
      } catch (err) {
        if (signal?.aborted) return;

        // Do not assume an unverified user
        // is a customer.
        setAccountType("guest");
        setAccountName("");
        setError(
          err instanceof Error
            ? err.message
            : "Unable to verify account."
        );
      } finally {
        if (!signal?.aborted) {
          setAccountLoading(false);
        }
      }
    },
    [session?.user]
  );

  useEffect(() => {
    if (isPending) return;

    const controller = new AbortController();

    void loadAccount(controller.signal);

    return () => controller.abort();
  }, [loadAccount, isPending]);

  // ==========================================
  // LOGOUT
  // ==========================================

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);
    setError("");

    try {
      const result = await authClient.signOut();

      if (result.error) {
        throw new Error(
          result.error.message || "Unable to sign out."
        );
      }

      setAccountType("guest");
      setAccountName("");
      setProfileOpen(false);
      setMobileOpen(false);

      // Cart contents remain stored locally.
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign out."
      );
    } finally {
      setLoggingOut(false);
    }
  }

  // ==========================================
  // CLOSE MENUS
  // ==========================================

  function closeMenus() {
    setMobileOpen(false);
    setProfileOpen(false);
  }

  function openShoppingCart() {
    closeMenus();
    openCart();
  }

  // ==========================================
  // ACCOUNT DESTINATION
  // ==========================================

  const dashboardLink =
    accountType === "admin"
      ? "/admin"
      : accountType === "staff"
        ? "/staff/orders"
        : null;

  const accountIsLoading =
    isPending || accountLoading;

  const isCustomer =
    !accountIsLoading &&
    accountType === "customer";

  const isGuest =
    !accountIsLoading &&
    accountType === "guest" &&
    !session?.user;

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <header className="sticky top-0 z-40 border-b border-[#e8ddcf] bg-[#fffaf3]/95 backdrop-blur-xl">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-5 lg:px-8">
        {/* BRAND */}
        <Link
          href="/"
          onClick={closeMenus}
          className="flex shrink-0 items-center gap-3"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#321e18] text-white">
            <Coffee size={23} />
          </span>

          <span className="flex flex-col">
            <span className="text-xl font-black tracking-[-0.04em] text-[#321e18]">
              BREW{" "}
              <span className="text-[#a66a42]">
                &
              </span>{" "}
              BEAN
            </span>

            <span className="text-[9px] font-semibold uppercase tracking-[0.25em] text-[#a66a42]">
              Your Everyday Ritual
            </span>
          </span>
        </Link>

        {/* DESKTOP NAVIGATION */}
        <nav className="hidden items-center gap-4 whitespace-nowrap text-sm font-semibold text-[#69574b] xl:flex">
          <Link
            href="/"
            className="hover:text-[#a66a42]"
          >
            Home
          </Link>

          <Link
            href="/#menu"
            className="hover:text-[#a66a42]"
          >
            Our Menu
          </Link>

          <Link
            href="/#about"
            className="hover:text-[#a66a42]"
          >
            Our Story
          </Link>

          {isCustomer && (
            <>
              <Link
                href="/orders"
                className="hover:text-[#a66a42]"
              >
                My Orders
              </Link>
              <Link
                href="/reservations"
                className="hover:text-[#a66a42]"
              >
                My Reservations
              </Link>

              <Link
                href="/rewards"
                className="hover:text-[#a66a42]"
              >
                My Rewards
              </Link>
            </>
          )}

          {dashboardLink && (
            <Link
              href={dashboardLink}
              className="inline-flex items-center gap-2 text-[#a66a42]"
            >
              <ShieldCheck size={16} />
              Dashboard
            </Link>
          )}
        </nav>

        {/* DESKTOP ACCOUNT AND CART */}
        <div className="flex items-center gap-2">
          {accountIsLoading ? (
            <Loader2
              size={20}
              className="hidden animate-spin text-[#a66a42] sm:block"
            />
          ) : isCustomer ? (
            <div className="relative hidden sm:block">
              <button
                type="button"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                onClick={() =>
                  setProfileOpen((value) => !value)
                }
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#321e18] hover:bg-[#f0e5d8]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ead6c0] text-[#7c5236]">
                  <UserRound size={19} />
                </span>

                <span className="max-w-28 truncate">
                  {accountName || "My Account"}
                </span>

                <ChevronDown size={16} />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-3 w-56 overflow-hidden rounded-2xl border border-[#e8ddcf] bg-white p-2 shadow-xl"
                >
                  <Link
                    role="menuitem"
                    href="/orders"
                    onClick={closeMenus}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-[#f8f4ed]"
                  >
                    <ClipboardList size={18} />
                    My Orders
                  </Link>

                  <Link
                    role="menuitem"
                    href="/reservations"
                    onClick={closeMenus}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-[#f8f4ed]"
                  >
                    <CalendarCheck2 size={18} />
                    My Reservations
                  </Link>

                  <Link
                    role="menuitem"
                    href="/rewards"
                    onClick={closeMenus}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-[#f8f4ed]"
                  >
                    <Gift size={18} />
                    My Rewards
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {loggingOut ? (
                      <Loader2
                        size={18}
                        className="animate-spin"
                      />
                    ) : (
                      <LogOut size={18} />
                    )}
                    Logout
                  </button>
                </div>
              )}
            </div>
          ) : isGuest ? (
            <div className="hidden items-center gap-2 lg:flex">
              <Link
                href="/login"
                className="rounded-xl px-4 py-3 text-sm font-bold text-[#321e18] hover:bg-[#f0e5d8]"
              >
                Sign In
              </Link>

              <Link
                href="/register"
                className="rounded-xl border border-[#e0c7ad] px-4 py-3 text-sm font-bold text-[#795034] hover:bg-[#f0e5d8]"
              >
                Join Us
              </Link>

              <Link
                href="/admin/login"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#e0c7ad] px-4 py-3 text-sm font-bold text-[#795034] hover:bg-[#f0e5d8]"
              >
                <ShieldCheck size={16} />
                Admin Login
              </Link>
            </div>
          ) : dashboardLink ? (
            <Link
              href={dashboardLink}
              className="hidden rounded-xl px-4 py-3 text-sm font-bold text-[#321e18] hover:bg-[#f0e5d8] sm:inline-flex xl:hidden"
            >
              Dashboard
            </Link>
          ) : null}

          {/* CART BUTTON */}
          <button
            type="button"
            onClick={openShoppingCart}
            aria-label={`Open shopping cart with ${
              isReady ? itemCount : 0
            } items`}
            className="relative flex h-11 items-center gap-2 rounded-xl bg-[#321e18] px-4 text-white transition hover:bg-[#a66a42]"
          >
            <ShoppingBag size={19} />

            <span className="hidden text-sm font-bold sm:inline">
              Cart
            </span>

            {isReady && itemCount > 0 && (
              <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[#fffaf3] bg-[#c46a36] px-1 text-[11px] font-bold text-white">
                {itemCount > 99 ? "99+" : itemCount}
              </span>
            )}
          </button>

          {/* MOBILE MENU BUTTON */}
          <button
            type="button"
            aria-label={
              mobileOpen
                ? "Close navigation"
                : "Open navigation"
            }
            aria-expanded={mobileOpen}
            onClick={() =>
              setMobileOpen((value) => !value)
            }
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#e7d9c9] text-[#321e18] xl:hidden"
          >
            {mobileOpen ? (
              <X size={21} />
            ) : (
              <Menu size={21} />
            )}
          </button>
        </div>
      </div>

      {/* MOBILE NAVIGATION */}
      {mobileOpen && (
        <nav className="flex flex-col gap-1 border-t border-[#e8ddcf] bg-[#fffaf3] px-5 py-4 text-sm font-semibold text-[#321e18] xl:hidden">
          <Link
            href="/"
            onClick={closeMenus}
            className="rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
          >
            Home
          </Link>

          <Link
            href="/#menu"
            onClick={closeMenus}
            className="rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
          >
            Our Menu
          </Link>

          <Link
            href="/#about"
            onClick={closeMenus}
            className="rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
          >
            Our Story
          </Link>

          {isCustomer && (
            <>
              <div className="px-3 py-3 text-xs font-bold uppercase tracking-widest text-[#a66a42]">
                {accountName || "Customer Account"}
              </div>

              <Link
                href="/orders"
                onClick={closeMenus}
                className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
              >
                <ClipboardList size={18} />
                My Orders
              </Link>

              <Link
                href="/reservations"
                onClick={closeMenus}
                className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
              >
                <CalendarCheck2 size={18} />
                My Reservations
              </Link>

              <Link
                href="/rewards"
                onClick={closeMenus}
                className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
              >
                <Gift size={18} />
                My Rewards
              </Link>

              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-left text-red-700 hover:bg-red-50"
              >
                <LogOut size={18} />
                Logout
              </button>
            </>
          )}

          {isGuest && (
            <>
              <Link
                href="/login"
                onClick={closeMenus}
                className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
              >
                <LogIn size={18} />
                Sign In
              </Link>

              <Link
                href="/register"
                onClick={closeMenus}
                className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
              >
                <UserPlus size={18} />
                Create Account
              </Link>

              <Link
                href="/admin/login"
                onClick={closeMenus}
                className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
              >
                <ShieldCheck size={18} />
                Admin Login
              </Link>
            </>
          )}

          {dashboardLink && (
            <Link
              href={dashboardLink}
              onClick={closeMenus}
              className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-[#f0e5d8]"
            >
              <ShieldCheck size={18} />
              Open Dashboard
            </Link>
          )}
        </nav>
      )}

      {error && (
        <div
          role="alert"
          className="border-t border-red-200 bg-red-50 px-5 py-3 text-center text-xs text-red-700"
        >
          {error}
        </div>
      )}
    </header>
  );
}