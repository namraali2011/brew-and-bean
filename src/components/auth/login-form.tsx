"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Coffee,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

// ============================================
// TYPES
// ============================================

type LoginMode = "customer" | "admin" | "staff";

interface LoginFormProps {
  mode: LoginMode;
}

interface AccessResponse {
  accountType?: LoginMode;
  destination?: string;
  error?: string;
}

// ============================================
// LOGIN FORM
// ============================================

export default function LoginForm({
  mode,
}: LoginFormProps) {
  const router = useRouter();

  // Form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);

  // Request state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const titles: Record<LoginMode, string> = {
    customer: "Welcome Back",
    admin: "Super Admin Login",
    staff: "Staff Login",
  };

  const descriptions: Record<LoginMode, string> = {
    customer:
      "Sign in to enjoy your favourite coffee and rewards.",
    admin:
      "Secure access to the Brew & Bean management console.",
    staff:
      "Sign in to manage your assigned café operations.",
  };

  // ==========================================
  // LOGIN HANDLER
  // ==========================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      // Authenticate credentials using Better Auth.
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (result.error) {
        setError(
          result.error.message ||
            "Invalid email or password."
        );
        return;
      }

      // Verify account type on the server.
      const response = await fetch(
        "/api/auth-destination",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const access: AccessResponse =
        await response.json();

      if (!response.ok) {
        await authClient.signOut();

        setError(
          access.error ||
            "Unable to verify account permissions."
        );

        return;
      }

      // Do not allow account types to cross portals.
      if (
        access.accountType !== mode ||
        !access.destination
      ) {
        await authClient.signOut();

        setError(
          mode === "customer"
            ? "This account cannot use the customer login."
            : "This account does not have access to this portal."
        );

        return;
      }

      // Only allow known internal destinations.
      const allowedDestinations = [
        "/",
        "/admin",
        "/staff/orders",
      ];

      if (
        !allowedDestinations.includes(
          access.destination
        )
      ) {
        await authClient.signOut();

        setError("Invalid account destination.");
        return;
      }

      // Redirect to the authorized destination.
      router.replace(access.destination);
      router.refresh();
    } catch {
      setError(
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // UI
  // ==========================================

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f4ed] px-4 py-12">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xl shadow-stone-200/50">
        {/* Top decoration */}
        <div className="h-2 bg-[#a66a42]" />

        <div className="p-7 sm:p-9">
          {/* Branding */}
          <div className="mb-6 flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#321e18] text-white shadow-lg">
              <Coffee size={31} />
            </div>
          </div>

          <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.25em] text-[#a66a42]">
            Brew & Bean Café
          </p>

          <h1 className="text-center text-3xl font-extrabold text-[#321e18]">
            {titles[mode]}
          </h1>

          <p className="mx-auto mt-3 max-w-xs text-center text-sm leading-6 text-stone-500">
            {descriptions[mode]}
          </p>

          {/* Login Form */}
          <form
            onSubmit={handleSubmit}
            className="mt-8 space-y-5"
          >
            {/* Email */}
            <div>
              <label
                htmlFor="login-email"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Email Address
              </label>

              <div className="relative">
                <Mail
                  size={19}
                  aria-hidden="true"
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
                />

                <input
                  id="login-email"
                  type="email"
                  required
                  maxLength={255}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="Enter your email"
                  className="w-full rounded-xl border border-stone-300 bg-white py-3.5 pl-12 pr-4 text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/15"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Password
              </label>

              <div className="relative">
                <LockKeyhole
                  size={19}
                  aria-hidden="true"
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
                />

                <input
                  id="login-password"
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-stone-300 bg-white py-3.5 pl-12 pr-12 text-stone-900 outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/15"
                />

                {/* Password visibility toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  aria-pressed={showPassword}
                  title={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 transition hover:bg-stone-100 hover:text-[#321e18] focus:outline-none focus:ring-2 focus:ring-[#a66a42]"
                >
                  {showPassword ? (
                    <EyeOff
                      size={20}
                      aria-hidden="true"
                    />
                  ) : (
                    <Eye
                      size={20}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </div>
            </div>

            {/* Password recovery — customers only */}
            {mode === "customer" && (
              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="text-sm font-semibold text-[#a66a42] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a66a42]"
                >
                  Forgot Password?
                </Link>
              </div>
            )}

            {/* Error message */}
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
              >
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-3.5 font-bold text-white transition hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2
                    size={19}
                    className="animate-spin"
                  />
                  Signing In...
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>

          {/* Customer registration only */}
          {mode === "customer" && (
            <p className="mt-6 text-center text-sm text-stone-600">
              Don't have an account?{" "}
              <Link
                href="/register"
                className="font-bold text-[#a66a42] hover:underline"
              >
                Create Account
              </Link>
            </p>
          )}

          {/* Return to homepage */}
          <div className="mt-7 border-t border-stone-100 pt-6 text-center">
            <Link
              href="/"
              className="text-sm font-medium text-stone-500 transition hover:text-[#321e18]"
            >
              Return to Café Homepage
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}