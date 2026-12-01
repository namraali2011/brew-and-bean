import { NextResponse } from "next/server";

import {
  getAccountDestination,
  getCurrentUser,
} from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // ========================================
    // STEP 1 — VERIFY BETTER AUTH SESSION
    // ========================================

    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication required.",
          accountType: "guest",
          destination: "/login",
        },
        {
          status: 401,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // ========================================
    // STEP 2 — GET ACCOUNT CLASSIFICATION
    // ========================================

    // Uses the central permission system.
    // Account classification is based on
    // the user's actual database membership.

    const account = await getAccountDestination();

    // ========================================
    // STEP 3 — BLOCK INACTIVE STAFF
    // ========================================

    if (account.accountType === "inactive_staff") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Your staff account has been deactivated. Please contact the café administrator.",
          accountType: "inactive_staff",
          destination: "/403",
        },
        {
          status: 403,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // ========================================
    // STEP 4 — RETURN VERIFIED DESTINATION
    // ========================================

    return NextResponse.json(
      {
        success: true,
        accountType: account.accountType,
        destination: account.destination,

        user: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "Vary": "Cookie",
        },
      }
    );
  } catch (error) {
    console.error(
      "Account destination lookup failed:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Unable to verify account access. Please try again.",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}