
"use client";

import {
  Suspense,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import {
  Coffee,
  ArrowLeft,
  ArrowRight,
  LockKeyhole,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Check,
  X,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

// ============================================
// RESET PASSWORD FORM
// ============================================

function ResetPasswordForm() {
  const searchParams = useSearchParams();

  const token = searchParams.get("token");
  const tokenError = searchParams.get("error");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");

  // ==========================================
  // PASSWORD VALIDATION
  // ==========================================

  const requirements = [
    {
      label: "At least 8 characters",
      valid: password.length >= 8,
    },
    {
      label: "Maximum 128 characters",
      valid:
        password.length > 0 &&
        password.length <= 128,
    },
    {
      label: "Passwords match",
      valid:
        password.length > 0 &&
        password === confirmPassword,
    },
  ];

  const isValid = requirements.every(
    (requirement) => requirement.valid
  );

  // ==========================================
  // SUBMIT PASSWORD RESET
  // ==========================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading || completed) return;

    setError("");

    if (!token || tokenError) {
      setError(
        "Your password reset link is invalid or expired."
      );
      return;
    }

    if (!isValid) {
      setError(
        "Please complete all password requirements."
      );
      return;
    }

    setLoading(true);

    try {
      const { error: resetError } =
        await authClient.resetPassword({
          newPassword: password,
          token,
        });

      if (resetError) {
        setError(
          resetError.message ||
            "Unable to reset your password. Your link may have expired."
        );

        return;
      }

      setPassword("");
      setConfirmPassword("");
      setCompleted(true);

      // Remove the used token from the URL.
      window.history.replaceState(
        null,
        "",
        "/reset-password"
      );
    } catch {
      setError(
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // SUCCESS SCREEN
  // ==========================================

  if (completed) {
    return (
      <section className="w-full rounded-3xl border border-[#e8ddcf] bg-white p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-50 text-emerald-700">
          <CheckCircle2 size={40} />
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight">
          Password Updated!
        </h1>

        <p
          role="status"
          className="mt-4 text-sm leading-7 text-stone-600"
        >
          Your Brew &amp; Bean password has been
          successfully reset. You can now sign in
          using your new password.
        </p>

        <div className="mt-6 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">
          <ShieldCheck
            size={23}
            className="mx-auto mb-2"
          />

          Your previous account sessions have
          been invalidated for your security.
        </div>

        <Link
          href="/login"
          className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl bg-[#321e18] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#503428]"
        >
          Sign In Now
          <ArrowRight size={18} />
        </Link>
      </section>
    );
  }

  // ==========================================
  // INVALID OR EXPIRED LINK
  // ==========================================

  if (!token || tokenError) {
    return (
      <section className="w-full rounded-3xl border border-[#e8ddcf] bg-white p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-red-50 text-red-700">
          <AlertCircle size={38} />
        </div>

        <h1 className="text-3xl font-extrabold">
          Invalid Reset Link
        </h1>

        <p className="mt-4 text-sm leading-7 text-stone-600">
          This password reset link is invalid,
          missing, or has expired. Please request
          a new password reset email.
        </p>

        <Link
          href="/forgot-password"
          className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-4 text-sm font-bold text-white"
        >
          Request New Reset Link
          <ArrowRight size={18} />
        </Link>

        <Link
          href="/login"
          className="mt-4 block text-sm font-semibold text-[#a66a42] hover:underline"
        >
          Return to Login
        </Link>
      </section>
    );
  }

  // ==========================================
  // RESET PASSWORD FORM
  // ==========================================

  return (
    <section className="w-full rounded-3xl border border-[#e8ddcf] bg-white p-7 shadow-[0_15px_60px_rgba(50,30,24,0.08)] sm:p-10">
      <div className="mb-7">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f4e7d8] text-[#a66a42]">
          <LockKeyhole size={29} />
        </div>

        <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#a66a42]">
          Customer Account Recovery
        </p>

        <h1 className="text-3xl font-extrabold tracking-tight">
          Create New Password
        </h1>

        <p className="mt-4 text-sm leading-7 text-stone-600">
          Choose a new password to secure your
          Brew &amp; Bean account.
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

          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        {/* NEW PASSWORD */}

        <div>
          <label
            htmlFor="new-password"
            className="mb-2 block text-sm font-bold"
          >
            New Password
          </label>

          <div className="relative">
            <LockKeyhole
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#a66a42]"
            />

            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              disabled={loading}
              value={password}
              onChange={(event) =>
                setPassword(event.target.value)
              }
              placeholder="Enter your new password"
              className="w-full rounded-xl border border-[#ded1c3] bg-white py-3.5 pl-12 pr-12 text-sm outline-none focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10"
            />

            <button
              type="button"
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
              onClick={() =>
                setShowPassword((previous) => !previous)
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

        {/* CONFIRM PASSWORD */}

        <div>
          <label
            htmlFor="confirm-password"
            className="mb-2 block text-sm font-bold"
          >
            Confirm New Password
          </label>

          <div className="relative">
            <LockKeyhole
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#a66a42]"
            />

            <input
              id="confirm-password"
              type={
                showConfirmPassword
                  ? "text"
                  : "password"
              }
              autoComplete="new-password"
              required
              maxLength={128}
              disabled={loading}
              value={confirmPassword}
              onChange={(event) =>
                setConfirmPassword(event.target.value)
              }
              placeholder="Re-enter your new password"
              className="w-full rounded-xl border border-[#ded1c3] bg-white py-3.5 pl-12 pr-12 text-sm outline-none focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10"
            />

            <button
              type="button"
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
              onClick={() =>
                setShowConfirmPassword(
                  (previous) => !previous
                )
              }
              className="absolute right-4 top-1/2 -translate-y-1/2 text-stone-500 hover:text-[#321e18]"
            >
              {showConfirmPassword ? (
                <EyeOff size={19} />
              ) : (
                <Eye size={19} />
              )}
            </button>
          </div>
        </div>

        {/* PASSWORD REQUIREMENTS */}

        <div className="rounded-xl border border-[#e8ddcf] bg-[#f8f4ed] p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide">
            Password Requirements
          </p>

          <div className="space-y-2.5">
            {requirements.map((requirement) => (
              <div
                key={requirement.label}
                className={`flex items-center gap-2 text-xs ${
                  requirement.valid
                    ? "text-emerald-700"
                    : "text-stone-500"
                }`}
              >
                {requirement.valid ? (
                  <Check size={16} />
                ) : (
                  <X size={16} />
                )}

                {requirement.label}
              </div>
            ))}
          </div>
        </div>

        {/* RESET BUTTON */}

        <button
          type="submit"
          disabled={loading || !isValid}
          className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#321e18] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2
                size={19}
                className="animate-spin"
              />
              Updating Password...
            </>
          ) : (
            <>
              <ShieldCheck size={19} />
              Reset Password
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-xs leading-6 text-stone-500">
        Having trouble with your reset link?{" "}

        <Link
          href="/forgot-password"
          className="font-bold text-[#a66a42] hover:underline"
        >
          Request a new one
        </Link>
      </p>
    </section>
  );
}

// ============================================
// MAIN PAGE
// ============================================

export default function ResetPasswordPage() {
  return (
    <main className="min-h-screen bg-[#fffaf3] text-[#321e18]">
      {/* HEADER */}

      <header className="border-b border-[#e8ddcf] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#321e18] text-white">
              <Coffee size={23} />
            </span>

            <span className="text-xl font-black tracking-tight">
              BREW{" "}
              <span className="text-[#a66a42]">
                &
              </span>{" "}
              BEAN
            </span>
          </Link>

          <Link
            href="/login"
            className="flex items-center gap-2 text-sm font-semibold text-[#795034]"
          >
            <ArrowLeft size={17} />
            Back to Login
          </Link>
        </div>
      </header>

      {/* RESET FORM */}

      <div className="mx-auto flex min-h-[80vh] max-w-lg items-center px-5 py-12">
        <Suspense
          fallback={
            <div className="flex w-full items-center justify-center gap-3 rounded-3xl border border-[#e8ddcf] bg-white p-12">
              <Loader2
                size={24}
                className="animate-spin text-[#a66a42]"
              />

              <span className="text-sm text-stone-500">
                Loading secure reset page...
              </span>
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </div>

      <footer className="px-5 py-6 text-center text-xs text-stone-500">
        Brew &amp; Bean — Your Everyday Ritual
      </footer>
    </main>
  );
}
