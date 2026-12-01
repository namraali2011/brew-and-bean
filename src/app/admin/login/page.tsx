"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import {
  Coffee,
  ShieldCheck,
  Users,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  ArrowRight,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

// ============================================
// TYPES
// ============================================

type LoginType = "admin" | "staff";

type AccountType =
  | "guest"
  | "customer"
  | "admin"
  | "staff"
  | "inactive_staff";

interface AuthDestinationResponse {
  success?: boolean;
  accountType?: AccountType;
  destination?: string;
  error?: string;
}

// ============================================
// COMPONENT
// ============================================

export default function ManagementLoginPage() {
  const router = useRouter();

  const [loginType, setLoginType] =
    useState<LoginType>("admin");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ==========================================
  // SWITCH LOGIN TYPE
  // ==========================================

  function switchLoginType(type: LoginType) {
    if (loading) return;

    setLoginType(type);
    setError("");
    setPassword("");
  }

  // ==========================================
  // LOGIN SUBMISSION
  // ==========================================

  async function handleLogin(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setError("");

    if (!email.trim() || !password) {
      setError(
        "Please enter your email address and password."
      );
      return;
    }

    setLoading(true);

    try {
      // --------------------------------------
      // 1. AUTHENTICATE WITH BETTER AUTH
      // --------------------------------------

      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (result.error) {
        throw new Error(
          result.error.message ||
            "Invalid email or password."
        );
      }

      // --------------------------------------
      // 2. VERIFY ACCOUNT ROLE
      // --------------------------------------

      const response = await fetch(
        "/api/auth-destination",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data =
        (await response.json()) as AuthDestinationResponse;

      const accountType = data.accountType;

      if (accountType === "inactive_staff") {
        await authClient.signOut();

        throw new Error(
          "Your staff account has been deactivated. Contact the Super Administrator."
        );
      }

      // --------------------------------------
      // 3. SUPER ADMIN LOGIN
      // --------------------------------------

      if (loginType === "admin") {
        if (
          response.ok &&
          data.success &&
          accountType === "admin"
        ) {
          router.replace("/admin");
          router.refresh();
          return;
        }

        await authClient.signOut();

        throw new Error(
          "This account does not have Super Administrator access. Select Staff Login if you have a staff account."
        );
      }

      // --------------------------------------
      // 4. STAFF LOGIN
      // --------------------------------------

      if (loginType === "staff") {
        if (
          response.ok &&
          data.success &&
          accountType === "staff"
        ) {
          router.replace("/staff/orders");
          router.refresh();
          return;
        }

        await authClient.signOut();

        throw new Error(
          "This account does not have active Staff access. Please use the correct login type."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f4ed] px-5 py-10">
      <div className="w-full max-w-md">
        {/* BRAND */}
        <Link
          href="/"
          className="mb-8 flex flex-col items-center gap-3"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#321e18] text-white shadow-lg">
            <Coffee size={29} />
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-black tracking-tight text-[#321e18]">
              BREW{" "}
              <span className="text-[#a66a42]">&</span>{" "}
              BEAN
            </h1>

            <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#a66a42]">
              Management Portal
            </p>
          </div>
        </Link>

        {/* LOGIN CARD */}
        <div className="overflow-hidden rounded-3xl border border-[#e9dfd3] bg-white shadow-xl">
          {/* LOGIN TABS */}
          <div className="grid grid-cols-2 border-b border-[#e9dfd3] bg-[#faf6f0] p-2">
            <button
              type="button"
              onClick={() =>
                switchLoginType("admin")
              }
              aria-pressed={loginType === "admin"}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3.5 text-sm font-bold transition ${
                loginType === "admin"
                  ? "bg-[#321e18] text-white shadow-md"
                  : "text-[#806c5d] hover:bg-[#eee5da]"
              }`}
            >
              <ShieldCheck size={18} />
              Super Admin
            </button>

            <button
              type="button"
              onClick={() =>
                switchLoginType("staff")
              }
              aria-pressed={loginType === "staff"}
              className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3.5 text-sm font-bold transition ${
                loginType === "staff"
                  ? "bg-[#321e18] text-white shadow-md"
                  : "text-[#806c5d] hover:bg-[#eee5da]"
              }`}
            >
              <Users size={18} />
              Staff / Waiter
            </button>
          </div>

          <div className="p-7 sm:p-9">
            {/* TITLE */}
            <div className="mb-7">
              <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#f3e7d8] text-[#a66a42]">
                {loginType === "admin" ? (
                  <ShieldCheck size={25} />
                ) : (
                  <Users size={25} />
                )}
              </div>

              <h2 className="text-2xl font-extrabold tracking-tight text-[#321e18]">
                {loginType === "admin"
                  ? "Administrator Login"
                  : "Staff Login"}
              </h2>

              <p className="mt-3 text-sm leading-6 text-stone-500">
                {loginType === "admin"
                  ? "Sign in to manage the café, menu, employees and customer orders."
                  : "Sign in to access your assigned staff workspace and manage orders."}
              </p>
            </div>

            {/* FORM */}
            <form
              onSubmit={handleLogin}
              className="space-y-5"
            >
              {/* EMAIL */}
              <div>
                <label
                  htmlFor="management-email"
                  className="mb-2 block text-sm font-semibold text-[#321e18]"
                >
                  Email Address
                </label>

                <div className="relative">
                  <Mail
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
                  />

                  <input
                    id="management-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) =>
                      setEmail(event.target.value)
                    }
                    placeholder="Enter your email address"
                    className="w-full rounded-xl border border-stone-200 py-3.5 pl-12 pr-4 text-sm text-[#321e18] outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10"
                  />
                </div>
              </div>

              {/* PASSWORD */}
              <div>
                <label
                  htmlFor="management-password"
                  className="mb-2 block text-sm font-semibold text-[#321e18]"
                >
                  Password
                </label>

                <div className="relative">
                  <LockKeyhole
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
                  />

                  <input
                    id="management-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-stone-200 py-3.5 pl-12 pr-12 text-sm text-[#321e18] outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((value) => !value)
                    }
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-500 hover:text-[#321e18]"
                  >
                    {showPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>
                </div>
              </div>

              {/* ERROR MESSAGE */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                  <AlertCircle
                    size={19}
                    className="mt-0.5 shrink-0"
                  />

                  <p>{error}</p>
                </div>
              )}

              {/* SUBMIT */}
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#321e18] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-60"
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
                    Sign In as{" "}
                    {loginType === "admin"
                      ? "Super Admin"
                      : "Staff"}
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
            </form>

            {/* FOOTER */}
            <div className="mt-7 border-t border-stone-100 pt-6 text-center">
              <p className="text-xs leading-6 text-stone-500">
                {loginType === "admin"
                  ? "Administrator access is restricted to authorised accounts."
                  : "Staff accounts are created and managed by the Super Administrator."}
              </p>
            </div>
          </div>
        </div>

        {/* CUSTOMER LOGIN */}
        <div className="mt-6 text-center">
          <p className="text-sm text-[#806c5d]">
            Looking for customer login?
          </p>

          <Link
            href="/login"
            className="mt-2 inline-flex items-center gap-2 text-sm font-bold text-[#7d4b2f] hover:underline"
          >
            Customer Sign In
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </main>
  );
}