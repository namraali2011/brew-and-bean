"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Coffee,
  Gift,
  Award,
  Coins,
  UserRound,
  ArrowRight,
  ArrowLeft,
  TrendingUp,
  History,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  LockKeyhole,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  Info,
  CalendarDays,
  Percent,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

interface RewardsResponse {
  success: boolean;
  error?: string;

  customer: {
    name: string;
    roleName: "regular_customer" | "loyalty_member";
    displayName: string;
    isLoyaltyMember: boolean;
    loyaltyJoinedAt: string | null;
  };

  rewards: {
    canViewRewards: boolean;
    canViewHistory: boolean;

    loyaltyPoints: number | null;
    lifetimePointsEarned: number | null;
    lifetimePointsRedeemed: number | null;

    rewardValuePaisa: string | null;

    canEarn: boolean;
    canRedeem: boolean;

    pointsNeeded: number | null;
    redemptionEnabled: boolean;
  };

  settings: {
    isEnabled: boolean;
    spendingThreshold: number;
    pointsPerThreshold: number;
    redemptionValue: number;
    minimumRedemptionPoints: number;
    maximumDiscountPercent: number;
  };

  transactions: LoyaltyTransaction[];

  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

interface LoyaltyTransaction {
  id: string;
  order_id: string | null;

  transaction_type:
    | "earned"
    | "redeemed"
    | "adjustment"
    | "refund";

  points: string;
  balance_after: string;

  description: string;
  created_at: string;

  order_total: number | null;
}

// ============================================
// FORMAT HELPERS
// ============================================

function formatPoints(
  value: string | number | null
): string {
  try {
    return BigInt(value ?? 0).toLocaleString("en-PK");
  } catch {
    return "0";
  }
}

function formatMoney(
  value: string | number | null
): string {
  try {
    const paisa = BigInt(value ?? 0);

    const negative = paisa < BigInt(0);

    const absolute = negative ? -paisa : paisa;

    const rupees = absolute / BigInt(100);

    const remainder = absolute % BigInt(100);

    return `${negative ? "-" : ""}PKR ${rupees.toLocaleString(
      "en-PK"
    )}${
      remainder > BigInt(0)
        ? `.${remainder.toString().padStart(2, "0")}`
        : ""
    }`;
  } catch {
    return "PKR 0";
  }
}

function formatDate(
  value: string | null
): string {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

const TRANSACTION_LABELS = {
  earned: "Points Earned",
  redeemed: "Points Redeemed",
  adjustment: "Balance Adjustment",
  refund: "Points Refunded",
};

// ============================================
// REWARDS PAGE
// ============================================

export default function RewardsPage() {
  const router = useRouter();

  const [data, setData] =
    useState<RewardsResponse | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [page, setPage] =
    useState(1);

  const [refreshKey, setRefreshKey] =
    useState(0);

  // ==========================================
  // LOAD CUSTOMER REWARDS
  // ==========================================

  const loadRewards = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/customer/rewards?page=${page}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal,
          }
        );

        if (signal.aborted) return;

        if (response.status === 401) {
          router.replace("/login");
          return;
        }

        if (response.status === 403) {
          router.replace("/403");
          return;
        }

        const result: RewardsResponse =
          await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error ||
              "Unable to load your rewards."
          );
        }

        if (signal.aborted) return;

        setData(result);

        if (
          page > result.pagination.totalPages
        ) {
          setPage(result.pagination.totalPages);
        }
      } catch (error) {
        if (signal.aborted) return;

        setData(null);

        setError(
          error instanceof Error
            ? error.message
            : "Unable to retrieve your rewards."
        );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [page, router]
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadRewards(controller.signal);

    return () => controller.abort();
  }, [loadRewards, refreshKey]);

  function refreshRewards() {
    setRefreshKey((previous) => previous + 1);
  }

  // ==========================================
  // LOADING STATE
  // ==========================================

  if (loading && !data) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f8f4ed]">
        <Loader2
          size={36}
          className="animate-spin text-[#a66a42]"
        />

        <p className="text-sm text-stone-500">
          Loading your rewards...
        </p>
      </main>
    );
  }

  // ==========================================
  // ERROR STATE
  // ==========================================

  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8f4ed] p-6">
        <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle
            size={42}
            className="mx-auto text-red-500"
          />

          <h1 className="mt-5 text-xl font-bold text-[#321e18]">
            Unable to Load Rewards
          </h1>

          <p className="mt-3 text-sm leading-6 text-stone-500">
            {error ||
              "Your rewards information is currently unavailable."}
          </p>

          <button
            type="button"
            onClick={refreshRewards}
            className="mt-6 w-full rounded-xl bg-[#321e18] py-3 font-semibold text-white hover:bg-[#503428]"
          >
            Try Again
          </button>

          <Link
            href="/"
            className="mt-4 inline-block text-sm font-medium text-[#a66a42] hover:underline"
          >
            Return to Homepage
          </Link>
        </div>
      </main>
    );
  }

  const {
    customer,
    rewards,
    settings,
    transactions,
    pagination,
  } = data;

  const balance = rewards.loyaltyPoints ?? 0;

  const progress = Math.min(
    100,
    Math.max(
      0,
      (balance /
        Math.max(
          1,
          settings.minimumRedemptionPoints
        )) *
        100
    )
  );

  const firstName =
    customer.name.trim().split(/\s+/)[0] ||
    "Customer";

  // ==========================================
  // MAIN INTERFACE
  // ==========================================

  return (
    <main className="min-h-screen bg-[#f8f4ed]">

      {/* PAGE HEADER */}

      <header className="border-b border-[#e8ddcf] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3"
          >
            <div className="rounded-xl bg-[#321e18] p-3 text-white">
              <Coffee size={23} />
            </div>

            <div>
              <p className="text-lg font-extrabold text-[#321e18]">
                Brew &amp; Bean
              </p>

              <p className="text-xs text-stone-500">
                Your Everyday Ritual
              </p>
            </div>
          </Link>

          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold text-[#795034] hover:text-[#321e18]"
          >
            <ArrowLeft size={17} />

            <span className="hidden sm:inline">
              Back to Café
            </span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 lg:px-8 lg:py-12">

        {/* WELCOME SECTION */}

        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#a66a42]">
              Brew &amp; Bean Rewards
            </p>

            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#321e18] sm:text-4xl">
              Welcome, {firstName}.
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-6 text-stone-500">
              Discover your membership benefits,
              manage your rewards and make every
              visit a little more rewarding.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={refreshRewards}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#ded1c1] bg-white px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-stone-50 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={
                loading ? "animate-spin" : ""
              }
            />

            Refresh Rewards
          </button>
        </div>

        {/* PROGRAMME DISABLED NOTICE */}

        {!settings.isEnabled && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <Info
              size={21}
              className="mt-0.5 shrink-0 text-amber-700"
            />

            <div>
              <p className="font-semibold text-amber-900">
                Loyalty Programme Temporarily Paused
              </p>

              <p className="mt-2 text-sm leading-6 text-amber-800">
                Earning and redeeming points are
                currently unavailable. Any existing
                points will remain in your account.
              </p>
            </div>
          </div>
        )}

        {/* ==================================== */}
        {/* REGULAR CUSTOMER EXPERIENCE          */}
        {/* ==================================== */}

        {!rewards.canViewRewards ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">

            {/* CURRENT MEMBERSHIP */}

            <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
              <div className="bg-[#321e18] p-8 text-white">
                <div className="mb-8 inline-flex rounded-2xl bg-white/10 p-4">
                  <UserRound size={32} />
                </div>

                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#dca77b]">
                  Current Membership
                </p>

                <h2 className="mt-3 text-3xl font-extrabold">
                  {customer.displayName}
                </h2>

                <p className="mt-3 text-sm leading-6 text-stone-300">
                  Your account gives you access to
                  café orders, table reservations
                  and your personal order history.
                </p>
              </div>

              <div className="space-y-4 p-6">
                {[
                  "Order your favourite food and drinks",
                  "Reserve your preferred table",
                  "Manage your orders and reservations",
                ].map((benefit) => (
                  <div
                    key={benefit}
                    className="flex items-center gap-3 text-sm text-stone-600"
                  >
                    <CheckCircle2
                      size={19}
                      className="shrink-0 text-emerald-700"
                    />

                    {benefit}
                  </div>
                ))}

                <Link
                  href="/#menu"
                  className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#503428]"
                >
                  Explore Our Menu
                  <ArrowRight size={17} />
                </Link>
              </div>
            </section>

            {/* LOYALTY MEMBERSHIP INTRODUCTION */}

            <section className="rounded-3xl border border-[#e8ddcf] bg-white p-7 shadow-sm sm:p-9">
              <div className="inline-flex rounded-2xl bg-[#f0e5d8] p-4 text-[#795034]">
                <Gift size={30} />
              </div>

              <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-[#a66a42]">
                More Rewards. More Moments.
              </p>

              <h2 className="mt-3 text-2xl font-extrabold text-[#321e18]">
                Discover Loyalty Membership
              </h2>

              <p className="mt-3 text-sm leading-7 text-stone-500">
                Make your café visits even more
                rewarding with our exclusive
                loyalty programme.
              </p>

              <div className="mt-7 space-y-5">
                {[
                  {
                    icon: Coins,
                    title: "Earn Reward Points",
                    description:
                      "Receive points when qualifying orders are completed.",
                  },
                  {
                    icon: Gift,
                    title: "Enjoy Reward Discounts",
                    description:
                      "Redeem accumulated points on eligible future orders.",
                  },
                  {
                    icon: History,
                    title: "Track Your Rewards",
                    description:
                      "View your balance, lifetime earnings and transaction history.",
                  },
                ].map((benefit) => {
                  const Icon = benefit.icon;

                  return (
                    <div
                      key={benefit.title}
                      className="flex items-start gap-4"
                    >
                      <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
                        <Icon size={21} />
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-[#321e18]">
                          {benefit.title}
                        </h3>

                        <p className="mt-1 text-xs leading-6 text-stone-500">
                          {benefit.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-7 flex items-start gap-3 rounded-2xl border border-[#e8ddcf] bg-[#f8f4ed] p-5">
                <LockKeyhole
                  size={20}
                  className="mt-0.5 shrink-0 text-[#a66a42]"
                />

                <div>
                  <p className="text-sm font-bold text-[#321e18]">
                    Membership Activation
                  </p>

                  <p className="mt-2 text-xs leading-6 text-stone-600">
                    Loyalty membership is managed
                    by the café administrator.
                    Please contact the café team
                    if you would like to become
                    a Loyalty Member.
                  </p>
                </div>
              </div>
            </section>
          </div>
        ) : (

          /* ================================== */
          /* LOYALTY MEMBER EXPERIENCE           */
          /* ================================== */

          <div className="space-y-7">

            {/* PREMIUM MEMBERSHIP CARD */}

            <section className="relative overflow-hidden rounded-3xl bg-[#321e18] p-7 text-white shadow-xl shadow-[#321e18]/15 sm:p-10">

              <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border-[45px] border-white/5" />

              <div className="pointer-events-none absolute -bottom-36 -right-16 h-80 w-80 rounded-full border-[45px] border-white/5" />

              <div className="relative z-10">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <Award
                      size={23}
                      className="text-[#dca77b]"
                    />

                    <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#dca77b]">
                      Loyalty Member
                    </span>
                  </div>

                  <Coffee
                    size={30}
                    className="text-[#dca77b]/70"
                  />
                </div>

                <p className="mt-10 text-sm text-stone-300">
                  Available Reward Points
                </p>

                <div className="mt-2 flex flex-wrap items-baseline gap-3">
                  <p className="break-all text-5xl font-extrabold tracking-tight sm:text-6xl">
                    {formatPoints(balance)}
                  </p>

                  <span className="text-xl text-[#dca77b]">
                    pts
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Gift
                    size={19}
                    className="text-[#dca77b]"
                  />

                  <p className="text-sm text-[#e6c5a6]">
                    Nominal reward value:{" "}
                    <span className="font-bold">
                      {formatMoney(
                        rewards.rewardValuePaisa
                      )}
                    </span>
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t border-white/15 pt-5">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-stone-400">
                      Member Name
                    </p>

                    <p className="mt-1 font-semibold">
                      {customer.name}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-stone-400">
                      Member Since
                    </p>

                    <p className="mt-1 font-semibold">
                      {formatDate(
                        customer.loyaltyJoinedAt
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* REWARD STATISTICS */}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  label: "Lifetime Points Earned",
                  value: formatPoints(
                    rewards.lifetimePointsEarned
                  ),
                  icon: TrendingUp,
                  color:
                    "bg-emerald-100 text-emerald-700",
                },
                {
                  label: "Lifetime Points Redeemed",
                  value: formatPoints(
                    rewards.lifetimePointsRedeemed
                  ),
                  icon: Gift,
                  color:
                    "bg-amber-100 text-amber-800",
                },
                {
                  label: "Maximum Discount",
                  value:
                    `${settings.maximumDiscountPercent}%`,
                  icon: Percent,
                  color:
                    "bg-[#f0e5d8] text-[#795034]",
                },
              ].map((stat) => {
                const Icon = stat.icon;

                return (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-medium text-stone-500">
                        {stat.label}
                      </p>

                      <div
                        className={`rounded-xl p-3 ${stat.color}`}
                      >
                        <Icon size={21} />
                      </div>
                    </div>

                    <p className="mt-4 text-3xl font-extrabold text-[#321e18]">
                      {stat.value}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* REDEMPTION AND PROGRAMME RULES */}

            <div className="grid items-start gap-6 lg:grid-cols-2">

              {/* REDEMPTION PROGRESS */}

              <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-[#f0e5d8] p-3 text-[#795034]">
                    <Gift size={22} />
                  </div>

                  <div>
                    <h2 className="font-extrabold text-[#321e18]">
                      Reward Redemption
                    </h2>

                    <p className="mt-1 text-xs text-stone-500">
                      Track your redemption eligibility
                    </p>
                  </div>
                </div>

                <div className="mt-7 flex items-center justify-between text-sm">
                  <span className="text-stone-500">
                    Current progress
                  </span>

                  <span className="font-bold text-[#321e18]">
                    {formatPoints(balance)} /{" "}
                    {formatPoints(
                      settings.minimumRedemptionPoints
                    )} pts
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="Redemption progress"
                  aria-valuenow={Math.round(progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-3 h-3 overflow-hidden rounded-full bg-stone-100"
                >
                  <div
                    className="h-full rounded-full bg-[#a66a42] transition-all duration-500"
                    style={{
                      width: `${progress}%`,
                    }}
                  />
                </div>

                {rewards.canRedeem ? (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-center gap-2 font-semibold text-emerald-800">
                      <CheckCircle2 size={18} />

                      Minimum Threshold Reached
                    </div>

                    <p className="mt-2 text-xs leading-6 text-emerald-700">
                      Your balance meets the minimum
                      redemption requirement.
                      The actual discount depends on
                      your eligible order value and
                      the programme limits.
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl bg-[#f8f4ed] p-4">
                    <p className="text-sm font-semibold text-[#795034]">
                      {!rewards.redemptionEnabled
                        ? "Redemption Currently Disabled"
                        : (rewards.pointsNeeded ?? 0) > 0
                          ? `${formatPoints(
                              rewards.pointsNeeded
                            )} more points needed`
                          : "Redemption Unavailable"}
                    </p>

                    <p className="mt-2 text-xs leading-6 text-stone-600">
                      {!rewards.redemptionEnabled
                        ? "Your existing balance will be preserved."
                        : (rewards.pointsNeeded ?? 0) > 0
                          ? "Complete qualifying orders to accumulate more reward points."
                          : "Your current permissions do not allow reward redemption."}
                    </p>
                  </div>
                )}

                <Link
                  href="/#menu"
                  className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#503428]"
                >
                  <ShoppingBag size={18} />
                  Explore Our Menu
                  <ArrowRight size={17} />
                </Link>
              </section>

              {/* PROGRAMME RULES */}

              <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-[#f0e5d8] p-3 text-[#795034]">
                    <Coins size={22} />
                  </div>

                  <div>
                    <h2 className="font-extrabold text-[#321e18]">
                      How Rewards Work
                    </h2>

                    <p className="mt-1 text-xs text-stone-500">
                      Current loyalty programme rules
                    </p>
                  </div>
                </div>

                <div className="mt-6 divide-y divide-stone-100">
                  {[
                    {
                      label: "Earn Points",
                      value:
                        `${settings.pointsPerThreshold} point(s) per ${formatMoney(
                          settings.spendingThreshold
                        )}`,
                    },
                    {
                      label: "Value Per Point",
                      value: formatMoney(
                        settings.redemptionValue
                      ),
                    },
                    {
                      label: "Minimum Redemption",
                      value:
                        `${formatPoints(
                          settings.minimumRedemptionPoints
                        )} points`,
                    },
                    {
                      label: "Maximum Order Discount",
                      value:
                        `${settings.maximumDiscountPercent}%`,
                    },
                    {
                      label: "Earning Status",
                      value: rewards.canEarn
                        ? "Active"
                        : "Unavailable",
                    },
                  ].map((rule) => (
                    <div
                      key={rule.label}
                      className="flex items-center justify-between gap-4 py-4"
                    >
                      <span className="text-xs text-stone-500 sm:text-sm">
                        {rule.label}
                      </span>

                      <span className="text-right text-xs font-bold text-[#321e18] sm:text-sm">
                        {rule.value}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-start gap-3 rounded-xl bg-[#f8f4ed] p-4">
                  <Info
                    size={18}
                    className="mt-0.5 shrink-0 text-[#a66a42]"
                  />

                  <p className="text-xs leading-6 text-stone-600">
                    Points are awarded only after
                    qualifying orders are completed.
                    Pending, confirmed and cancelled
                    orders do not earn points.
                  </p>
                </div>
              </section>
            </div>

            {/* TRANSACTION HISTORY */}

            {rewards.canViewHistory && (
              <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-stone-100 p-6">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-[#f0e5d8] p-3 text-[#795034]">
                      <History size={22} />
                    </div>

                    <div>
                      <h2 className="font-extrabold text-[#321e18]">
                        Rewards History
                      </h2>

                      <p className="mt-1 text-xs text-stone-500">
                        Your loyalty points activity
                      </p>
                    </div>
                  </div>

                  <span className="rounded-lg bg-stone-100 px-3 py-2 text-xs font-medium text-stone-600">
                    {pagination.total} transactions
                  </span>
                </div>

                {loading ? (
                  <div className="flex min-h-40 items-center justify-center">
                    <Loader2
                      size={28}
                      className="animate-spin text-[#a66a42]"
                    />
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                    <div className="rounded-2xl bg-[#f8f4ed] p-5">
                      <History
                        size={34}
                        className="text-[#a66a42]"
                      />
                    </div>

                    <h3 className="mt-5 font-bold text-[#321e18]">
                      No Rewards Activity Yet
                    </h3>

                    <p className="mt-2 max-w-sm text-sm leading-6 text-stone-500">
                      Your points transactions will
                      appear here once you earn or
                      redeem loyalty rewards.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {transactions.map((transaction) => {
                      const positive =
                        BigInt(transaction.points) >
                        BigInt(0);

                      return (
                        <article
                          key={transaction.id}
                          className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`rounded-xl p-3 ${
                                positive
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {positive ? (
                                <TrendingUp size={21} />
                              ) : (
                                <Gift size={21} />
                              )}
                            </div>

                            <div>
                              <h3 className="text-sm font-bold text-[#321e18]">
                                {
                                  TRANSACTION_LABELS[
                                    transaction.transaction_type
                                  ]
                                }
                              </h3>

                              <p className="mt-1 text-xs leading-5 text-stone-500">
                                {transaction.description}
                              </p>

                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-stone-400">
                                <CalendarDays size={13} />

                                {formatDate(
                                  transaction.created_at
                                )}

                                {transaction.order_id && (
                                  <span>
                                    · Order #
                                    {transaction.order_id
                                      .slice(0, 8)
                                      .toUpperCase()}
                                  </span>
                                )}
                              </div>

                              {transaction.order_total !==
                                null && (
                                <p className="mt-2 text-xs text-stone-500">
                                  Order total:{" "}
                                  {formatMoney(
                                    transaction.order_total
                                  )}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pl-14 sm:pl-0 sm:text-right">
                            <p
                              className={`text-xl font-extrabold ${
                                positive
                                  ? "text-emerald-700"
                                  : "text-[#795034]"
                              }`}
                            >
                              {positive ? "+" : ""}
                              {formatPoints(
                                transaction.points
                              )}{" "}
                              pts
                            </p>

                            <p className="mt-1 text-xs text-stone-500">
                              Balance:{" "}
                              {formatPoints(
                                transaction.balance_after
                              )}
                            </p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* HISTORY PAGINATION */}

                {pagination.totalPages > 1 && (
                  <div className="flex items-center justify-between gap-3 border-t border-stone-100 p-5">
                    <button
                      type="button"
                      disabled={page <= 1 || loading}
                      onClick={() =>
                        setPage(
                          (previous) => previous - 1
                        )
                      }
                      className="rounded-lg border border-stone-200 p-2.5 text-[#321e18] hover:bg-stone-100 disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ChevronLeft size={19} />
                    </button>

                    <span className="text-xs font-medium text-stone-500">
                      Page {pagination.page} of{" "}
                      {pagination.totalPages}
                    </span>

                    <button
                      type="button"
                      disabled={
                        page >= pagination.totalPages ||
                        loading
                      }
                      onClick={() =>
                        setPage(
                          (previous) => previous + 1
                        )
                      }
                      className="rounded-lg border border-stone-200 p-2.5 text-[#321e18] hover:bg-stone-100 disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ChevronRight size={19} />
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* QUICK LINKS */}

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Link
            href="/orders"
            className="group flex items-center gap-4 rounded-2xl border border-[#e8ddcf] bg-white p-5 transition hover:border-[#a66a42]"
          >
            <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
              <ShoppingBag size={22} />
            </div>

            <div className="flex-1">
              <p className="font-bold text-[#321e18]">
                My Orders
              </p>

              <p className="mt-1 text-xs text-stone-500">
                View your order history
              </p>
            </div>

            <ArrowRight
              size={19}
              className="text-stone-400 group-hover:text-[#a66a42]"
            />
          </Link>

          <Link
            href="/reservations"
            className="group flex items-center gap-4 rounded-2xl border border-[#e8ddcf] bg-white p-5 transition hover:border-[#a66a42]"
          >
            <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
              <CalendarDays size={22} />
            </div>

            <div className="flex-1">
              <p className="font-bold text-[#321e18]">
                My Reservations
              </p>

              <p className="mt-1 text-xs text-stone-500">
                Manage your café bookings
              </p>
            </div>

            <ArrowRight
              size={19}
              className="text-stone-400 group-hover:text-[#a66a42]"
            />
          </Link>
        </div>
      </div>

      {/* FOOTER */}

      <footer className="mt-5 border-t border-[#e8ddcf] bg-white px-5 py-7 text-center">
        <p className="text-sm font-bold text-[#321e18]">
          Brew &amp; Bean Café
        </p>

        <p className="mt-2 text-xs text-stone-500">
          Every visit. Every moment. More rewarding.
        </p>
      </footer>
    </main>
  );
}