import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-6 text-center">
      <h1 className="text-7xl font-bold text-red-600">
        403
      </h1>

      <h2 className="mt-5 text-2xl font-semibold text-stone-900">
        Access Denied
      </h2>

      <p className="mt-3 max-w-md text-stone-600">
        You do not have permission to access this page.
      </p>

      <Link
        href="/"
        className="mt-8 rounded-lg bg-stone-900 px-6 py-3 text-white hover:bg-stone-700"
      >
        Return to Homepage
      </Link>
    </main>
  );
}