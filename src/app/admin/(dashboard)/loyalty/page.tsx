
"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  Gift,
  Settings2,
  Calculator,
  Save,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Coins,
  Percent,
  TrendingUp,
  ShieldCheck,
  Clock,
  RotateCcw,
  Info,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

interface LoyaltySettings {
  isEnabled: boolean;
  spendingThreshold: number;
  pointsPerThreshold: number;
  redemptionValue: number;
  minimumRedemptionPoints: number;
  maximumDiscountPercent: number;
  updatedAt: string;
  updatedBy: string | null;
  updatedByName: string | null;
}

interface SettingsForm {
  isEnabled: boolean;
  spendingThreshold: string;
  pointsPerThreshold: string;
  redemptionValue: string;
  minimumRedemptionPoints: string;
  maximumDiscountPercent: string;
}

interface SettingsResponse {
  success: boolean;
  settings: LoyaltySettings;
  error?: string;
  message?: string;
}

// ============================================
// DEFAULT FORM
// ============================================

const DEFAULT_FORM: SettingsForm = {
  isEnabled: true,
  spendingThreshold: "100",
  pointsPerThreshold: "1",
  redemptionValue: "5",
  minimumRedemptionPoints: "50",
  maximumDiscountPercent: "25",
};

// ============================================
// FORMAT HELPERS
// ============================================

function formatMoney(paisa: number): string {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(paisa / 100);
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-PK");
}

function formatDate(value?: string): string {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Karachi",
  });
}

function settingsToForm(
  settings: LoyaltySettings
): SettingsForm {
  return {
    isEnabled: settings.isEnabled,

    spendingThreshold: String(
      settings.spendingThreshold / 100
    ),

    pointsPerThreshold: String(
      settings.pointsPerThreshold
    ),

    redemptionValue: String(
      settings.redemptionValue / 100
    ),

    minimumRedemptionPoints: String(
      settings.minimumRedemptionPoints
    ),

    maximumDiscountPercent: String(
      settings.maximumDiscountPercent
    ),
  };
}

// ============================================
// INPUT VALIDATION
// ============================================

function parseMoney(value: string): number {
  const normalized = value.trim();

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return NaN;
  }

  const result = Math.round(
    Number(normalized) * 100
  );

  return Number.isSafeInteger(result)
    ? result
    : NaN;
}

function parseInteger(value: string): number {
  const normalized = value.trim();

  if (!/^\d+$/.test(normalized)) {
    return NaN;
  }

  const result = Number(normalized);

  return Number.isSafeInteger(result)
    ? result
    : NaN;
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function LoyaltySettingsPage() {
  const [settings, setSettings] =
    useState<LoyaltySettings | null>(null);

  const [form, setForm] =
    useState<SettingsForm>(DEFAULT_FORM);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  // Rewards calculator

  const [exampleOrder, setExampleOrder] =
    useState("5000");

  // ==========================================
  // LOAD SETTINGS
  // ==========================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadSettings() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          "/api/admin/loyalty/settings",
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data: SettingsResponse =
          await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error ||
              "Unable to retrieve loyalty settings."
          );
        }

        if (controller.signal.aborted) {
          return;
        }

        setSettings(data.settings);
        setForm(settingsToForm(data.settings));
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        setError(
          error instanceof Error
            ? error.message
            : "Unable to load loyalty settings."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadSettings();

    return () => controller.abort();
  }, [refreshKey]);

  // ==========================================
  // FORM HANDLERS
  // ==========================================

  function updateField<K extends keyof SettingsForm>(
    field: K,
    value: SettingsForm[K]
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setError("");
    setSuccess("");
  }

  const hasChanges =
    settings !== null &&
    JSON.stringify(form) !==
      JSON.stringify(settingsToForm(settings));

  function discardChanges() {
    if (!settings) return;

    setForm(settingsToForm(settings));
    setError("");
    setSuccess("");
  }

  function refreshSettings() {
    if (
      hasChanges &&
      !window.confirm(
        "Discard unsaved changes and reload settings?"
      )
    ) {
      return;
    }

    setSuccess("");
    setRefreshKey((previous) => previous + 1);
  }

  // ==========================================
  // PARSE SETTINGS
  // ==========================================

  const spendingThreshold = parseMoney(
    form.spendingThreshold
  );

  const pointsPerThreshold = parseInteger(
    form.pointsPerThreshold
  );

  const redemptionValue = parseMoney(
    form.redemptionValue
  );

  const minimumRedemptionPoints = parseInteger(
    form.minimumRedemptionPoints
  );

  const maximumDiscountPercent = parseInteger(
    form.maximumDiscountPercent
  );

  const validSettings =
    Number.isSafeInteger(spendingThreshold) &&
    spendingThreshold >= 100 &&
    spendingThreshold <= 100000000 &&
    Number.isSafeInteger(pointsPerThreshold) &&
    pointsPerThreshold >= 1 &&
    pointsPerThreshold <= 1000 &&
    Number.isSafeInteger(redemptionValue) &&
    redemptionValue >= 1 &&
    redemptionValue <= 1000000 &&
    Number.isSafeInteger(minimumRedemptionPoints) &&
    minimumRedemptionPoints >= 1 &&
    minimumRedemptionPoints <= 1000000 &&
    Number.isSafeInteger(maximumDiscountPercent) &&
    maximumDiscountPercent >= 0 &&
    maximumDiscountPercent <= 100 &&
    pointsPerThreshold * redemptionValue <=
      spendingThreshold;

  // ==========================================
  // LIVE REWARDS CALCULATOR
  // ==========================================

  const exampleOrderPaisa = parseMoney(exampleOrder);

  const calculatorValid =
    validSettings &&
    Number.isSafeInteger(exampleOrderPaisa) &&
    exampleOrderPaisa >= 0 &&
    exampleOrderPaisa <= 100000000;

  const examplePoints =
    calculatorValid && form.isEnabled
      ? Math.floor(
          exampleOrderPaisa / spendingThreshold
        ) * pointsPerThreshold
      : 0;

  const exampleRewardValue =
    calculatorValid && form.isEnabled
      ? examplePoints * redemptionValue
      : 0;

  const maximumDiscount =
    calculatorValid && form.isEnabled
      ? Math.floor(
          (exampleOrderPaisa *
            maximumDiscountPercent) /
            100
        )
      : 0;

  const maximumRedeemablePoints =
    calculatorValid && form.isEnabled
      ? Math.min(
          examplePoints,
          Math.floor(
            maximumDiscount / redemptionValue
          )
        )
      : 0;

  const eligibleRedemptionPoints =
    maximumRedeemablePoints >=
    minimumRedemptionPoints
      ? maximumRedeemablePoints
      : 0;

  const exampleRedemptionValue =
    eligibleRedemptionPoints *
    (calculatorValid ? redemptionValue : 0);

  const rewardRate =
    validSettings && form.isEnabled
      ? (
          (pointsPerThreshold *
            redemptionValue *
            100) /
          spendingThreshold
        ).toFixed(2)
      : "0.00";

  // ==========================================
  // SAVE SETTINGS
  // ==========================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving || !settings) {
      return;
    }

    setError("");
    setSuccess("");

    if (!validSettings) {
      setError(
        "Please enter valid loyalty settings before saving."
      );

      return;
    }

    if (!hasChanges) {
      return;
    }

    if (
      settings.redemptionValue !== redemptionValue &&
      !window.confirm(
        "Changing the redemption value will affect the value of existing customer points. Continue?"
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        "/api/admin/loyalty/settings",
        {
          method: "PATCH",
          credentials: "same-origin",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            isEnabled: form.isEnabled,
            spendingThreshold,
            pointsPerThreshold,
            redemptionValue,
            minimumRedemptionPoints,
            maximumDiscountPercent,
          }),
        }
      );

      const data: SettingsResponse =
        await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error ||
            "Unable to save loyalty settings."
        );
      }

      setSettings(data.settings);
      setForm(settingsToForm(data.settings));

      setSuccess(
        "Loyalty programme settings saved successfully."
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save loyalty settings."
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // SHARED INPUT STYLE
  // ==========================================

  const inputClass =
    "w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10 disabled:opacity-50";

  // ==========================================
  // LOADING STATE
  // ==========================================

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <Loader2
          size={36}
          className="animate-spin text-[#a66a42]"
        />

        <p className="text-sm text-stone-500">
          Loading loyalty settings...
        </p>
      </div>
    );
  }

  // ==========================================
  // FAILED INITIAL LOAD
  // ==========================================

  if (!settings) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
        <AlertCircle
          size={40}
          className="text-red-500"
        />

        <h1 className="mt-4 text-xl font-bold text-[#321e18]">
          Unable to Load Settings
        </h1>

        <p className="mt-2 text-sm text-stone-500">
          {error}
        </p>

        <button
          type="button"
          onClick={refreshSettings}
          className="mt-5 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-bold text-white"
        >
          Try Again
        </button>
      </div>
    );
  }

  // ==========================================
  // PAGE INTERFACE
  // ==========================================

  return (
    <div className="space-y-6 pb-10">

      {/* PAGE HEADER */}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
            Customer Rewards
          </p>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#321e18]">
            Loyalty Programme
          </h1>

          <p className="mt-2 text-sm leading-6 text-stone-500">
            Configure how loyalty members earn
            and redeem their reward points.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={refreshSettings}
          className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw size={17} />
          Refresh Settings
        </button>
      </div>

      {/* SUCCESS MESSAGE */}

      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          <CheckCircle2
            size={21}
            className="shrink-0"
          />

          {success}
        </div>
      )}

      {/* ERROR MESSAGE */}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle
            size={21}
            className="shrink-0"
          />

          {error}
        </div>
      )}

      {/* SUMMARY CARDS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">
              Saved Programme Status
            </p>

            <div className="rounded-xl bg-[#f0e5d8] p-3 text-[#795034]">
              <Gift size={22} />
            </div>
          </div>

          <p
            className={`mt-3 text-2xl font-extrabold ${
              settings.isEnabled
                ? "text-emerald-700"
                : "text-stone-500"
            }`}
          >
            {settings.isEnabled
              ? "Active"
              : "Disabled"}
          </p>

          <p className="mt-2 text-xs text-stone-500">
            Currently saved programme status
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">
              Proposed Reward Rate
            </p>

            <div className="rounded-xl bg-emerald-100 p-3 text-emerald-700">
              <TrendingUp size={22} />
            </div>
          </div>

          <p className="mt-3 text-2xl font-extrabold text-[#321e18]">
            {rewardRate}%
          </p>

          <p className="mt-2 text-xs text-stone-500">
            Nominal reward value per spending threshold
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-stone-500">
              Saved Maximum Discount
            </p>

            <div className="rounded-xl bg-amber-100 p-3 text-amber-700">
              <Percent size={22} />
            </div>
          </div>

          <p className="mt-3 text-2xl font-extrabold text-[#321e18]">
            {settings.maximumDiscountPercent}%
          </p>

          <p className="mt-2 text-xs text-stone-500">
            Maximum loyalty discount per order
          </p>
        </div>
      </div>

      {/* SETTINGS AND CALCULATOR */}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">

        {/* SETTINGS FORM */}

        <form
          onSubmit={handleSubmit}
          className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
        >

          <div className="flex items-center gap-3 border-b border-stone-100 p-5 sm:p-6">
            <div className="rounded-xl bg-[#f0e5d8] p-3 text-[#795034]">
              <Settings2 size={22} />
            </div>

            <div>
              <h2 className="font-bold text-[#321e18]">
                Programme Configuration
              </h2>

              <p className="mt-1 text-xs text-stone-500">
                Settings are stored permanently in NeonDB.
              </p>
            </div>
          </div>

          <div className="space-y-7 p-5 sm:p-6">

            {/* PROGRAMME STATUS */}

            <section>
              <div className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 bg-[#faf8f5] p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#321e18]">
                    Enable Loyalty Programme
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    Allow eligible members to earn and
                    redeem loyalty points.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-label="Enable loyalty programme"
                  aria-checked={form.isEnabled}
                  disabled={saving}
                  onClick={() =>
                    updateField(
                      "isEnabled",
                      !form.isEnabled
                    )
                  }
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    form.isEnabled
                      ? "bg-emerald-600"
                      : "bg-stone-300"
                  }`}
                >
                  <span
                    className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      form.isEnabled
                        ? "translate-x-5"
                        : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {!form.isEnabled && (
                <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                  Disabling the programme will prevent
                  new point earning and redemption once
                  order integration is active. Existing
                  customer balances will be preserved.
                </p>
              )}
            </section>

            {/* EARNING RULES */}

            <section className="border-t border-stone-100 pt-6">
              <div className="mb-5 flex items-center gap-2">
                <Coins
                  size={20}
                  className="text-[#a66a42]"
                />

                <h3 className="font-bold text-[#321e18]">
                  Points Earning Rules
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="spending-threshold"
                    className="mb-2 block text-sm font-semibold text-stone-700"
                  >
                    Spending Threshold (PKR)
                  </label>

                  <input
                    id="spending-threshold"
                    type="number"
                    required
                    min="1"
                    max="1000000"
                    step="0.01"
                    value={form.spendingThreshold}
                    disabled={saving}
                    onChange={(event) =>
                      updateField(
                        "spendingThreshold",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    Amount spent to qualify for each
                    group of reward points.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="points-per-threshold"
                    className="mb-2 block text-sm font-semibold text-stone-700"
                  >
                    Points Per Threshold
                  </label>

                  <input
                    id="points-per-threshold"
                    type="number"
                    required
                    min="1"
                    max="1000"
                    step="1"
                    value={form.pointsPerThreshold}
                    disabled={saving}
                    onChange={(event) =>
                      updateField(
                        "pointsPerThreshold",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    Number of points awarded for each
                    qualifying spending threshold.
                  </p>
                </div>
              </div>
            </section>

            {/* REDEMPTION RULES */}

            <section className="border-t border-stone-100 pt-6">
              <div className="mb-5 flex items-center gap-2">
                <Gift
                  size={20}
                  className="text-[#a66a42]"
                />

                <h3 className="font-bold text-[#321e18]">
                  Reward Redemption Rules
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="redemption-value"
                    className="mb-2 block text-sm font-semibold text-stone-700"
                  >
                    Value Per Point (PKR)
                  </label>

                  <input
                    id="redemption-value"
                    type="number"
                    required
                    min="0.01"
                    max="10000"
                    step="0.01"
                    value={form.redemptionValue}
                    disabled={saving}
                    onChange={(event) =>
                      updateField(
                        "redemptionValue",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    Monetary discount represented by
                    one redeemed loyalty point.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="minimum-redemption"
                    className="mb-2 block text-sm font-semibold text-stone-700"
                  >
                    Minimum Redemption Points
                  </label>

                  <input
                    id="minimum-redemption"
                    type="number"
                    required
                    min="1"
                    max="1000000"
                    step="1"
                    value={form.minimumRedemptionPoints}
                    disabled={saving}
                    onChange={(event) =>
                      updateField(
                        "minimumRedemptionPoints",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    Minimum points required for a
                    redemption transaction.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="maximum-discount"
                    className="mb-2 block text-sm font-semibold text-stone-700"
                  >
                    Maximum Discount Per Order (%)
                  </label>

                  <input
                    id="maximum-discount"
                    type="number"
                    required
                    min="0"
                    max="100"
                    step="1"
                    value={form.maximumDiscountPercent}
                    disabled={saving}
                    onChange={(event) =>
                      updateField(
                        "maximumDiscountPercent",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />

                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    Maximum percentage of an order
                    that may be covered using points.
                    Set to 0 to disable redemption.
                  </p>
                </div>
              </div>
            </section>

            {/* VALIDATION WARNING */}

            {!validSettings && (
              <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs leading-6 text-red-700">
                <AlertCircle
                  size={19}
                  className="mt-0.5 shrink-0"
                />

                <span>
                  Enter valid values within the
                  permitted ranges. The value of
                  points awarded must not exceed
                  the corresponding spending threshold.
                </span>
              </div>
            )}

            {/* IMPORTANT NOTICE */}

            <div className="flex items-start gap-3 rounded-xl border border-[#e8ddcf] bg-[#f8f4ed] p-4">
              <Info
                size={20}
                className="mt-0.5 shrink-0 text-[#a66a42]"
              />

              <p className="text-xs leading-6 text-stone-600">
                Changes apply to future qualifying
                transactions once the loyalty order
                integration is active. Changing the
                redemption value also changes the
                monetary value of previously earned
                but unspent points.
              </p>
            </div>
          </div>

          {/* FORM ACTIONS */}

          <div className="flex flex-col gap-3 border-t border-stone-100 bg-[#faf8f5] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <p className="text-xs text-stone-500">
              {hasChanges
                ? "You have unsaved changes."
                : "No unsaved changes."}
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!hasChanges || saving}
                onClick={discardChanges}
                className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40"
              >
                <RotateCcw size={16} />
                Discard Changes
              </button>

              <button
                type="submit"
                disabled={
                  saving ||
                  !hasChanges ||
                  !validSettings
                }
                className="flex items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-3 text-xs font-bold text-white hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving ? (
                  <>
                    <Loader2
                      size={17}
                      className="animate-spin"
                    />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save size={17} />
                    Save Settings
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* RIGHT COLUMN */}

        <div className="space-y-5">

          {/* REWARDS CALCULATOR */}

          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
            <div className="bg-[#321e18] p-5 text-white">
              <div className="flex items-center gap-3">
                <Calculator
                  size={23}
                  className="text-[#dca77b]"
                />

                <h2 className="font-bold">
                  Rewards Calculator
                </h2>
              </div>

              <p className="mt-2 text-xs leading-5 text-stone-300">
                Preview reward calculations using the
                current form values.
              </p>
            </div>

            <div className="space-y-5 p-5">
              <div>
                <label
                  htmlFor="example-order"
                  className="mb-2 block text-sm font-semibold text-stone-700"
                >
                  Example Order Total (PKR)
                </label>

                <input
                  id="example-order"
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  value={exampleOrder}
                  onChange={(event) =>
                    setExampleOrder(event.target.value)
                  }
                  className={inputClass}
                />
              </div>

              {!calculatorValid && (
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                  Enter valid settings and an example
                  order amount to calculate rewards.
                </p>
              )}

              <div className="rounded-xl border border-[#e8ddcf] bg-[#f8f4ed] p-4">
                <p className="text-xs font-medium text-stone-500">
                  Points Earned
                </p>

                <p className="mt-2 text-3xl font-extrabold text-[#a66a42]">
                  {formatNumber(examplePoints)}

                  <span className="ml-2 text-sm font-medium">
                    pts
                  </span>
                </p>

                <div className="mt-4 border-t border-[#e8ddcf] pt-4">
                  <p className="text-xs text-stone-500">
                    Future Reward Value
                  </p>

                  <p className="mt-2 text-2xl font-extrabold text-[#321e18]">
                    {formatMoney(exampleRewardValue)}
                  </p>
                </div>
              </div>

              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-stone-500">
                    Maximum Order Discount
                  </span>

                  <span className="font-bold text-[#321e18]">
                    {formatMoney(maximumDiscount)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-stone-500">
                    Minimum Redemption
                  </span>

                  <span className="font-bold text-[#321e18]">
                    {validSettings
                      ? formatNumber(
                          minimumRedemptionPoints
                        )
                      : "—"}{" "}
                    pts
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-stone-500">
                    Example Redeemable Discount
                  </span>

                  <span className="font-bold text-emerald-700">
                    {formatMoney(
                      exampleRedemptionValue
                    )}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-stone-100 p-3 text-xs leading-5 text-stone-600">
                This example assumes points are earned
                from a completed order and redeemed
                against a later order of the same value.
              </div>
            </div>
          </section>

          {/* LAST UPDATED */}

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Clock
                size={19}
                className="text-[#a66a42]"
              />

              <h2 className="text-sm font-bold text-[#321e18]">
                Last Configuration Update
              </h2>
            </div>

            <p className="mt-4 text-xs text-stone-500">
              Updated by
            </p>

            <p className="mt-1 text-sm font-semibold text-[#321e18]">
              {settings.updatedByName ||
                "System defaults"}
            </p>

            <p className="mt-4 text-xs text-stone-500">
              Last modified (PKT)
            </p>

            <p className="mt-1 text-sm font-semibold text-[#321e18]">
              {formatDate(settings.updatedAt)}
            </p>
          </section>

          {/* SECURITY NOTICE */}

          <section className="flex items-start gap-3 rounded-2xl border border-[#e8ddcf] bg-[#f8f4ed] p-5">
            <ShieldCheck
              size={24}
              className="shrink-0 text-[#a66a42]"
            />

            <div>
              <h2 className="text-sm font-bold text-[#321e18]">
                Restricted Configuration
              </h2>

              <p className="mt-2 text-xs leading-6 text-stone-600">
                Only the Super Admin can modify
                loyalty programme settings. Staff and
                customers cannot change reward rates
                or redemption rules.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
