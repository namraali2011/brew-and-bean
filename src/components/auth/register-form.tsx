
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Coffee,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
  UserRound,
  AlertCircle,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

// ============================================
// REGISTER FORM
// ============================================

export default function RegisterForm() {
  const router = useRouter();

  // Form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] =
    useState("");

  // Password visibility
  const [showPassword, setShowPassword] =
    useState(false);

  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  // Request state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [accountCreated, setAccountCreated] =
    useState(false);

  // ==========================================
  // REGISTRATION HANDLER
  // ==========================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading || accountCreated) return;

    setError("");

    const normalizedName = name.trim();

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    // ========================================
    // VALIDATE REGISTRATION DETAILS
    // ========================================

    if (
      normalizedName.length < 2 ||
      normalizedName.length > 100
    ) {
      setError(
        "Full name must contain between 2 and 100 characters."
      );
      return;
    }

    if (!normalizedEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (
      password.length < 8 ||
      password.length > 128
    ) {
      setError(
        "Password must contain between 8 and 128 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    let created = false;

    try {
      // ======================================
      // 1. CREATE BETTER AUTH ACCOUNT
      // ======================================

      const result = await authClient.signUp.email({
        name: normalizedName,
        email: normalizedEmail,
        password,
      });

      if (result.error) {
        setError(
          result.error.message ||
            "Registration failed."
        );

        return;
      }

      created = true;
      setAccountCreated(true);

      // Clear sensitive form values.
      setPassword("");
      setConfirmPassword("");

      // ======================================
      // 2. INITIALIZE CUSTOMER PROFILE
      // ======================================

      const response = await fetch(
        "/api/customer/profile",
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const profileResult = await response.json();

      if (!response.ok || !profileResult.success) {
        setError(
          "Your account has been created, but your customer profile could not be initialized. Continue to your account and try again."
        );

        return;
      }

      // ======================================
      // 3. REDIRECT CUSTOMER
      // ======================================

      router.replace("/");
      router.refresh();
    } catch {
      setError(
        created
          ? "Your account has been created, but profile initialization could not be completed. Continue to your account."
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // REGISTRATION PAGE
  // ==========================================

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f4ed] px-4 py-12">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xl shadow-stone-200/50">

        {/* Top decoration */}

        <div className="h-2 bg-[#a66a42]" />

        <div className="p-7 sm:p-9">

          {/* Branding */}

          <div className="mb-6 flex justify-center">
            <div className="rounded-2xl bg-[#4b2e23] p-4 text-white">
              <Coffee size={32} />
            </div>
          </div>

          <p className="mb-3 text-center text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
            Brew &amp; Bean Café
          </p>

          <h1 className="text-center text-3xl font-extrabold text-[#3b261e]">
            Create Your Account
          </h1>

          <p className="mt-3 text-center text-sm leading-6 text-stone-500">
            Join Brew &amp; Bean to reserve tables,
            place orders and discover our rewards
            programme.
          </p>

          {/* Registration form */}

          <form
            onSubmit={handleSubmit}
            className="mt-8 space-y-5"
          >

            {/* FULL NAME */}

            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Full Name
              </label>

              <input
                id="name"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                disabled={loading || accountCreated}
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                className="w-full rounded-xl border border-stone-300 p-3.5 text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10 disabled:opacity-60"
                placeholder="Enter your full name"
              />
            </div>

            {/* EMAIL */}

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Email Address
              </label>

              <input
                id="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                disabled={loading || accountCreated}
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                className="w-full rounded-xl border border-stone-300 p-3.5 text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10 disabled:opacity-60"
                placeholder="Enter your email"
              />
            </div>

            {/* PASSWORD */}

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Password
              </label>

              <div className="relative">
                <input
                  id="password"
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  disabled={loading || accountCreated}
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  className="w-full rounded-xl border border-stone-300 p-3.5 pr-12 text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10 disabled:opacity-60"
                  placeholder="At least 8 characters"
                />

                <button
                  type="button"
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  aria-pressed={showPassword}
                  onClick={() =>
                    setShowPassword(
                      (previous) => !previous
                    )
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-[#321e18]"
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>

              <p className="mt-2 text-xs text-stone-500">
                Use between 8 and 128 characters.
              </p>
            </div>

            {/* CONFIRM PASSWORD */}

            <div>
              <label
                htmlFor="confirm"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Confirm Password
              </label>

              <div className="relative">
                <input
                  id="confirm"
                  type={
                    showConfirmPassword
                      ? "text"
                      : "password"
                  }
                  required
                  maxLength={128}
                  autoComplete="new-password"
                  disabled={loading || accountCreated}
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(
                      event.target.value
                    )
                  }
                  className="w-full rounded-xl border border-stone-300 p-3.5 pr-12 text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10 disabled:opacity-60"
                  placeholder="Repeat password"
                />

                <button
                  type="button"
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  aria-pressed={showConfirmPassword}
                  onClick={() =>
                    setShowConfirmPassword(
                      (previous) => !previous
                    )
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-stone-500 hover:bg-stone-100 hover:text-[#321e18]"
                >
                  {showConfirmPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>

              {confirmPassword && !accountCreated && (
                <p
                  className={`mt-2 text-xs ${
                    password === confirmPassword
                      ? "text-emerald-700"
                      : "text-red-600"
                  }`}
                >
                  {password === confirmPassword
                    ? "Passwords match."
                    : "Passwords do not match."}
                </p>
              )}
            </div>

            {/* DEFAULT CUSTOMER MEMBERSHIP */}

            <div className="rounded-xl border border-[#e8ddcf] bg-[#f8f4ed] p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[#ead6c0] p-2.5 text-[#795034]">
                  <UserRound size={20} />
                </div>

                <div>
                  <p className="text-sm font-bold text-[#321e18]">
                    Regular Customer
                  </p>

                  <p className="mt-1 text-xs text-stone-500">
                    Your starting membership
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-6 text-stone-600">
                All new accounts begin as Regular
                Customers. Loyalty membership may
                be assigned by the café administrator.
              </p>
            </div>

            {/* ERROR MESSAGE */}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
              >
                <AlertCircle
                  size={19}
                  className="mt-0.5 shrink-0"
                />

                <span>{error}</span>
              </div>
            )}

            {/* SUBMIT BUTTON */}

            {accountCreated && !loading ? (
              <Link
                href="/login"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#4b2e23] px-5 py-4 font-bold text-white hover:bg-[#68412f]"
              >
                Continue to Your Account
                <ArrowRight size={18} />
              </Link>
            ) : (
              <button
                type="submit"
                disabled={loading || accountCreated}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#4b2e23] px-5 py-4 font-bold text-white transition hover:bg-[#68412f] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2
                      size={19}
                      className="animate-spin"
                    />
                    Creating Account...
                  </>
                ) : (
                  <>
                    Create Account
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
            )}
          </form>

          {/* LOGIN LINK */}

          <p className="mt-6 text-center text-sm text-stone-600">
            Already have an account?{" "}

            <Link
              href="/login"
              className="font-bold text-[#7b4b34] hover:underline"
            >
              Sign In
            </Link>
          </p>

          {/* HOME LINK */}

          <div className="mt-6 border-t border-stone-100 pt-5 text-center">
            <Link
              href="/"
              className="text-xs font-semibold text-stone-500 hover:text-[#321e18]"
            >
              Return to Café Homepage
            </Link>
          </div>

        </div>
      </div>
    </main>
  );
}
