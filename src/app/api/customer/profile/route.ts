
import { NextRequest, NextResponse } from "next/server";

import {
  getCurrentCustomerAccess,
} from "@/lib/customer-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(
  message: string,
  status: number
) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        Vary: "Cookie",
      },
    }
  );
}

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (!origin) return false;

  try {
    return (
      new URL(origin).origin ===
      request.nextUrl.origin
    );
  } catch {
    return false;
  }
}

// ============================================
// INITIALIZE CUSTOMER PROFILE
// ============================================

export async function POST(
  request: NextRequest
) {
  try {
    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

    // This helper automatically creates a
    // regular customer profile if missing.

    const access =
      await getCurrentCustomerAccess();

    if (!access.user) {
      return jsonError(
        "Authentication required.",
        401
      );
    }

    // Staff and Super Admin accounts
    // cannot initialize customer profiles.

    if (
      !access.isCustomer ||
      !access.profile ||
      access.accountType !== "customer"
    ) {
      return jsonError(
        "Customer account required.",
        403
      );
    }

    const profile = access.profile;

    return NextResponse.json(
      {
        success: true,

        message:
          "Customer profile initialized successfully.",

        profile: {
          userId: profile.userId,
          roleName: profile.roleName,
          displayName: profile.displayName,
          isLoyaltyMember:
            profile.isLoyaltyMember,
          loyaltyPoints:
            profile.loyaltyPoints,
          permissions: profile.permissions,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          Vary: "Cookie",
        },
      }
    );
  } catch (error) {
    console.error(
      "Customer profile initialization failed:",
      error
    );

    return jsonError(
      "Unable to initialize customer profile.",
      500
    );
  }
}
