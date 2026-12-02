
import { NextRequest, NextResponse } from "next/server";

import { sql } from "@/lib/db";

import {
  getCurrentCustomerAccess,
  getLoyaltySettings,
  hasCustomerPermission,
  CUSTOMER_PERMISSIONS,
} from "@/lib/customer-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 15;

// ============================================
// RESPONSE HELPERS
// ============================================

function jsonResponse(
  data: unknown,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      Vary: "Cookie",
    },
  });
}

function jsonError(
  message: string,
  status: number
) {
  return jsonResponse(
    {
      success: false,
      error: message,
    },
    status
  );
}

// ============================================
// GET CUSTOMER REWARDS
// ============================================

export async function GET(
  request: NextRequest
) {
  try {
    // ========================================
    // 1. AUTHENTICATE CUSTOMER
    // ========================================

    const access =
      await getCurrentCustomerAccess();

    if (!access.user) {
      return jsonError(
        "Authentication required.",
        401
      );
    }

    if (
      access.accountType !== "customer" ||
      !access.isCustomer ||
      !access.profile
    ) {
      return jsonError(
        "Customer account required.",
        403
      );
    }

    const profile = access.profile;

    // ========================================
    // 2. RETRIEVE PROGRAMME SETTINGS
    // ========================================

    const settings =
      await getLoyaltySettings();

    const canViewRewards =
      hasCustomerPermission(
        profile,
        CUSTOMER_PERMISSIONS.VIEW_LOYALTY
      );

    const canViewHistory =
      canViewRewards &&
      hasCustomerPermission(
        profile,
        CUSTOMER_PERMISSIONS.VIEW_LOYALTY_HISTORY
      );

    const hasEarningPermission =
      canViewRewards &&
      hasCustomerPermission(
        profile,
        CUSTOMER_PERMISSIONS.EARN_POINTS
      );

    const hasRedemptionPermission =
      canViewRewards &&
      hasCustomerPermission(
        profile,
        CUSTOMER_PERMISSIONS.REDEEM_POINTS
      );

    // ========================================
    // 3. VALIDATE PAGINATION
    // ========================================

    const requestedPage = Number(
      request.nextUrl.searchParams.get(
        "page"
      ) || "1"
    );

    if (
      !Number.isSafeInteger(requestedPage) ||
      requestedPage < 1 ||
      requestedPage > 10000
    ) {
      return jsonError(
        "Invalid page number.",
        400
      );
    }

    const page = requestedPage;

    const offset =
      (page - 1) * PAGE_SIZE;

    // ========================================
    // 4. CALCULATE REWARD ELIGIBILITY
    // ========================================

    const canEarn =
      settings.isEnabled &&
      hasEarningPermission;

    const canRedeem =
      settings.isEnabled &&
      hasRedemptionPermission &&
      settings.maximumDiscountPercent > 0 &&
      profile.loyaltyPoints >=
        settings.minimumRedemptionPoints;

    const pointsNeeded =
      canViewRewards
        ? Math.max(
            0,
            settings.minimumRedemptionPoints -
              profile.loyaltyPoints
          )
        : null;

    // Use BigInt to preserve exact monetary
    // calculations for large points balances.

    const rewardValuePaisa =
      canViewRewards
        ? (
            BigInt(profile.loyaltyPoints) *
            BigInt(settings.redemptionValue)
          ).toString()
        : null;

    // ========================================
    // 5. RETRIEVE TRANSACTION HISTORY
    // ========================================

    let transactions: unknown[] = [];

    let totalTransactions = 0;

    if (canViewHistory) {
      transactions = await sql`
        SELECT
          lt.id,
          lt.order_id,
          lt.transaction_type,

          lt.points::TEXT AS points,

          lt.balance_after::TEXT
            AS balance_after,

          lt.description,
          lt.created_at,

          o.total AS order_total

        FROM loyalty_transactions lt

        LEFT JOIN orders o
          ON o.id = lt.order_id
          AND o.user_id = lt.user_id

        WHERE lt.user_id = ${access.user.id}

        ORDER BY
          lt.created_at DESC,
          lt.id DESC

        LIMIT ${PAGE_SIZE}
        OFFSET ${offset}
      `;

      const countRows = await sql`
        SELECT COUNT(*)::INTEGER AS total

        FROM loyalty_transactions

        WHERE user_id = ${access.user.id}
      `;

      totalTransactions = Number(
        countRows[0]?.total || 0
      );
    }

    // ========================================
    // 6. RETURN CUSTOMER REWARDS DATA
    // ========================================

    return jsonResponse({
      success: true,

      customer: {
        name: access.user.name,

        roleName: profile.roleName,

        displayName: profile.displayName,

        isLoyaltyMember:
          profile.isLoyaltyMember,

        loyaltyJoinedAt:
          canViewRewards
            ? profile.loyaltyJoinedAt
            : null,
      },

      rewards: {
        canViewRewards,
        canViewHistory,

        loyaltyPoints:
          canViewRewards
            ? profile.loyaltyPoints
            : null,

        lifetimePointsEarned:
          canViewRewards
            ? profile.lifetimePointsEarned
            : null,

        lifetimePointsRedeemed:
          canViewRewards
            ? profile.lifetimePointsRedeemed
            : null,

        rewardValuePaisa,

        canEarn,
        canRedeem,

        pointsNeeded,

        redemptionEnabled:
          settings.isEnabled &&
          settings.maximumDiscountPercent > 0,
      },

      settings: {
        isEnabled: settings.isEnabled,

        spendingThreshold:
          settings.spendingThreshold,

        pointsPerThreshold:
          settings.pointsPerThreshold,

        redemptionValue:
          settings.redemptionValue,

        minimumRedemptionPoints:
          settings.minimumRedemptionPoints,

        maximumDiscountPercent:
          settings.maximumDiscountPercent,
      },

      transactions,

      pagination: {
        page,
        pageSize: PAGE_SIZE,

        total: totalTransactions,

        totalPages: Math.max(
          1,
          Math.ceil(
            totalTransactions / PAGE_SIZE
          )
        ),
      },
    });
  } catch (error) {
    console.error(
      "Customer rewards retrieval failed:",
      error
    );

    return jsonError(
      "Unable to retrieve customer rewards.",
      500
    );
  }
}
