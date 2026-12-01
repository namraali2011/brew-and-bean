"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import {
  Coffee,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  AlertCircle,
  ArrowRight,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

type AccountType =
  | "guest"
  | "customer"
  | "admin"
  | "staff"
  | "inactive_staff";

interface DestinationResponse {
  success?: boolean;
  accountType?: AccountType;
  destination?: string;
  error?: string;
}

export default function StaffLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      });

      if (result.error) {
        setError(
          result.error.message ||
            "Incorrect email or password."
        );
        return;
      }

      const response = await fetch(
        "/api/auth-destination",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data =
        (await response.json()) as DestinationResponse;

      if (data.accountType === "inactive_staff") {
        setError(
          "Your staff account is inactive. Contact the Super Administrator."
        );
        return;
      }

      if (data.accountType === "admin") {
        router.replace("/admin");
        router.refresh();
        return;
      }

      if (data.accountType === "customer") {
        setError(
          "This is a customer account. Please use Customer Login."
        );
        return;
      }

      if (
        !response.ok ||
        data.accountType !== "staff"
      ) {
        setError(
          data.error ||
            "This account does not have staff access."
        );
        return;
      }

      router.replace("/staff/orders");
      router.refresh();
    } catch {
      setError(
        "Unable to sign in. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f4ed] px-5 py-10">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-8 flex items-center justify-center gap-3"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#321e18] text-white">
            <Coffee size={25} />
          </span>

          <span className="text-2xl font-black tracking-tight text-[#321e18]">
            BREW & BEAN
          </span>
        </Link>

        <div className="rounded-3xl border border-[#e9dfd3] bg-white p-7 shadow-xl sm:p-9">
          <div className="mb-7">
            <div className="mb-5 inline-flex h-13 w-13 items-center justify-center rounded-2xl bg-[#f3e7d8] p-3 text-[#a66a42]">
              <LockKeyhole size={26} />
            </div>

            <h1 className="text-3xl font-extrabold text-[#321e18]">
              Staff Sign In
            </h1>

            <p className="mt-3 text-sm leading-6 text-stone-500">
              Access your Brew & Bean staff workspace
              using the credentials provided by your
              administrator.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-5"
          >
            <div>
              <label
                htmlFor="staff-email"
                className="mb-2 block text-sm font-semibold text-[#321e18]"
              >
                Staff Email
              </label>

              <div className="relative">
                <Mail
                  size={19}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
                />

                <input
                  id="staff-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="staff@example.com"
                  className="w-full rounded-xl border border-stone-200 py-3.5 pl-12 pr-4 text-sm outline-none focus:border-[#a66a42]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="staff-password"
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
                  id="staff-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-stone-200 py-3.5 pl-12 pr-12 text-sm outline-none focus:border-[#a66a42]"
                />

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
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-500"
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <AlertCircle
                  size={19}
                  className="mt-0.5 shrink-0"
                />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-4 font-bold text-white transition hover:bg-[#503428] disabled:opacity-60"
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
                  Sign In to Staff Portal
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>

          <div className="mt-7 border-t border-stone-100 pt-6 text-center">
            <p className="text-sm text-stone-500">
              Having trouble signing in?
            </p>

            <p className="mt-2 text-xs text-stone-500">
              Contact your Super Administrator to verify
              your account credentials or permissions.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-center gap-5 text-xs font-semibold text-[#785d4a]">
          <Link href="/login" className="hover:underline">
            Customer Login
          </Link>

          <Link
            href="/admin/login"
            className="hover:underline"
          >
            Admin Login
          </Link>
        </div>
      </div>
    </main>
  );
}