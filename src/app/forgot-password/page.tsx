
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

import {
  Coffee,
  Mail,
  ArrowLeft,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  LockKeyhole,
} from "lucide-react";

import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  // ==========================================
  // REQUEST PASSWORD RESET
  // ==========================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading) return;

    setError("");

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    if (!normalizedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);

    try {
      const { error: resetError } =
        await authClient.requestPasswordReset({
          email: normalizedEmail,
          redirectTo:
            `${window.location.origin}/reset-password`,
        });

      if (resetError) {
        setError(
          "Unable to process your request. Please try again later."
        );
        return;
      }

      // Display the same message regardless
      // of whether the customer account exists.

      setSubmitted(true);
    } catch {
      setError(
        "Something went wrong. Please try again later."
      );
    } finally {
      setLoading(false);
    }
  }

  // ==========================================
  // PAGE
  // ==========================================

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
            className="flex items-center gap-2 text-sm font-semibold text-[#795034] hover:text-[#321e18]"
          >
            <ArrowLeft size={17} />
            Back to Login
          </Link>
        </div>
      </header>

      {/* RECOVERY CARD */}

      <div className="mx-auto flex min-h-[80vh] max-w-lg items-center px-5 py-12">
        <section className="w-full rounded-3xl border border-[#e8ddcf] bg-white p-7 shadow-[0_15px_60px_rgba(50,30,24,0.08)] sm:p-10">

          {submitted ? (
            <>
              {/* SUCCESS SCREEN */}

              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 size={38} />
              </div>

              <h1 className="text-center text-3xl font-extrabold tracking-tight">
                Check Your Inbox
              </h1>

              <p
                role="status"
                className="mt-4 text-center text-sm leading-7 text-stone-600"
              >
                If this email belongs to an eligible
                Brew &amp; Bean customer account,
                you will receive a password reset link.
              </p>

              <div className="mt-6 rounded-xl border border-[#e8ddcf] bg-[#f8f4ed] p-4 text-center">
                <Mail
                  size={22}
                  className="mx-auto mb-3 text-[#a66a42]"
                />

                <p className="break-all text-sm font-bold">
                  {email.trim().toLowerCase()}
                </p>
              </div>

              <p className="mt-5 text-center text-xs leading-6 text-stone-500">
                The reset link expires after 30 minutes.
                If you cannot find the email, check
                your spam or junk folder.
              </p>

              <Link
                href="/login"
                className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#503428]"
              >
                Return to Login
                <ArrowRight size={17} />
              </Link>

              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setError("");
                }}
                className="mt-4 w-full rounded-xl border border-[#e8ddcf] px-5 py-3 text-sm font-semibold hover:bg-[#f8f4ed]"
              >
                Use a Different Email
              </button>
            </>
          ) : (
            <>
              {/* REQUEST FORM */}

              <div className="mb-7">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f4e7d8] text-[#a66a42]">
                  <LockKeyhole size={29} />
                </div>

                <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#a66a42]">
                  Customer Account Recovery
                </p>

                <h1 className="text-3xl font-extrabold tracking-tight">
                  Forgot Password?
                </h1>

                <p className="mt-4 text-sm leading-7 text-stone-600">
                  Enter the email address associated
                  with your customer account.
                  We&apos;ll send you a secure link
                  to create a new password.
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
                <div>
                  <label
                    htmlFor="email"
                    className="mb-2 block text-sm font-bold"
                  >
                    Email Address
                  </label>

                  <div className="relative">
                    <Mail
                      size={19}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#a66a42]"
                    />

                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      maxLength={254}
                      disabled={loading}
                      value={email}
                      onChange={(event) =>
                        setEmail(event.target.value)
                      }
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[#ded1c3] bg-white py-3.5 pl-12 pr-4 text-sm outline-none transition focus:border-[#a66a42] focus:ring-2 focus:ring-[#a66a42]/10 disabled:opacity-60"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !email.trim()}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#321e18] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2
                        size={19}
                        className="animate-spin"
                      />
                      Sending Request...
                    </>
                  ) : (
                    <>
                      Send Reset Link
                      <ArrowRight size={19} />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-7 rounded-xl border border-[#e8ddcf] bg-[#f8f4ed] p-4">
                <p className="flex items-center gap-2 text-xs font-bold">
                  <LockKeyhole size={16} />
                  Account Security
                </p>

                <p className="mt-2 text-xs leading-6 text-stone-600">
                  Password recovery is available only
                  for customer accounts. Staff members
                  should contact their Super Administrator
                  for password assistance.
                </p>
              </div>

              <p className="mt-7 text-center text-sm text-stone-500">
                Remember your password?{" "}
                <Link
                  href="/login"
                  className="font-bold text-[#a66a42] hover:underline"
                >
                  Sign In
                </Link>
              </p>
            </>
          )}
        </section>
      </div>

      <footer className="px-5 py-6 text-center text-xs text-stone-500">
        Brew &amp; Bean — Your Everyday Ritual
      </footer>
    </main>
  );
}
