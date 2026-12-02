
import { NextRequest, NextResponse } from "next/server";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

// ============================================
// CONFIGURATION
// ============================================

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// TYPES
// ============================================

interface LoyaltySettingsInput {
  isEnabled: boolean;
  spendingThreshold: number;
  pointsPerThreshold: number;
  redemptionValue: number;
  minimumRedemptionPoints: number;
  maximumDiscountPercent: number;
}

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
// SUPER ADMIN AUTHORIZATION
// ============================================

async function verifySuperAdmin() {
  const access = await getCurrentAccess();

  if (!access.user) {
    return {
      authorized: false as const,
      response: jsonError(
        "Authentication required.",
        401
      ),
    };
  }

  if (
    access.accountType !== "admin" ||
    !access.staff?.isSuperAdmin ||
    !access.staff?.isActive
  ) {
    return {
      authorized: false as const,
      response: jsonError(
        "Super Admin access required.",
        403
      ),
    };
  }

  return {
    authorized: true as const,
    user: access.user,
  };
}

// ============================================
// SAME-ORIGIN REQUEST VALIDATION
// ============================================

function isSameOrigin(
  request: NextRequest
): boolean {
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
// INTEGER VALIDATION
// ============================================

function isIntegerInRange(
  value: unknown,
  minimum: number,
  maximum: number
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= minimum &&
    value <= maximum
  );
}

// ============================================
// SETTINGS VALIDATION
// ============================================

function validateSettings(body: unknown):
  | {
      valid: true;
      settings: LoyaltySettingsInput;
    }
  | {
      valid: false;
      error: string;
    } {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return {
      valid: false,
      error: "Invalid request body.",
    };
  }

  const input =
    body as Record<string, unknown>;

  const allowedFields = [
    "isEnabled",
    "spendingThreshold",
    "pointsPerThreshold",
    "redemptionValue",
    "minimumRedemptionPoints",
    "maximumDiscountPercent",
  ];

  if (
    Object.keys(input).some(
      (key) => !allowedFields.includes(key)
    )
  ) {
    return {
      valid: false,
      error: "Unsupported settings fields.",
    };
  }

  if (typeof input.isEnabled !== "boolean") {
    return {
      valid: false,
      error: "Programme status must be a boolean.",
    };
  }

  // Monetary amounts are stored in paisa.
  // PKR 1 = 100 paisa.

  if (
    !isIntegerInRange(
      input.spendingThreshold,
      100,
      100000000
    )
  ) {
    return {
      valid: false,
      error:
        "Spending threshold must be between PKR 1 and PKR 1,000,000.",
    };
  }

  if (
    !isIntegerInRange(
      input.pointsPerThreshold,
      1,
      1000
    )
  ) {
    return {
      valid: false,
      error:
        "Points per threshold must be between 1 and 1,000.",
    };
  }

  if (
    !isIntegerInRange(
      input.redemptionValue,
      1,
      1000000
    )
  ) {
    return {
      valid: false,
      error:
        "Redemption value must be between PKR 0.01 and PKR 10,000.",
    };
  }

  if (
    !isIntegerInRange(
      input.minimumRedemptionPoints,
      1,
      1000000
    )
  ) {
    return {
      valid: false,
      error:
        "Minimum redemption points must be between 1 and 1,000,000.",
    };
  }

  if (
    !isIntegerInRange(
      input.maximumDiscountPercent,
      0,
      100
    )
  ) {
    return {
      valid: false,
      error:
        "Maximum discount must be between 0% and 100%.",
    };
  }

  // Prevent reward issuance exceeding
  // the qualifying amount spent.

  const rewardValue =
    input.pointsPerThreshold *
    input.redemptionValue;

  if (
    rewardValue > input.spendingThreshold
  ) {
    return {
      valid: false,
      error:
        "The value of points earned cannot exceed the spending threshold.",
    };
  }

  return {
    valid: true,

    settings: {
      isEnabled: input.isEnabled,

      spendingThreshold:
        input.spendingThreshold,

      pointsPerThreshold:
        input.pointsPerThreshold,

      redemptionValue:
        input.redemptionValue,

      minimumRedemptionPoints:
        input.minimumRedemptionPoints,

      maximumDiscountPercent:
        input.maximumDiscountPercent,
    },
  };
}

// ============================================
// FORMAT SETTINGS RESPONSE
// ============================================

function formatSettings(
  row: Record<string, unknown>
) {
  return {
    isEnabled: row.is_enabled === true,

    spendingThreshold: Number(
      row.spending_threshold
    ),

    pointsPerThreshold: Number(
      row.points_per_threshold
    ),

    redemptionValue: Number(
      row.redemption_value
    ),

    minimumRedemptionPoints: Number(
      row.minimum_redemption_points
    ),

    maximumDiscountPercent: Number(
      row.maximum_discount_percent
    ),

    updatedAt: row.updated_at,

    updatedBy: row.updated_by ?? null,

    updatedByName:
      row.updated_by_name ?? null,
  };
}

// ============================================
// GET: RETRIEVE LOYALTY SETTINGS
// ============================================

export async function GET() {
  try {
    const authorization =
      await verifySuperAdmin();

    if (!authorization.authorized) {
      return authorization.response;
    }

    const rows = await sql`
      SELECT
        ls.is_enabled,
        ls.spending_threshold,
        ls.points_per_threshold,
        ls.redemption_value,
        ls.minimum_redemption_points,
        ls.maximum_discount_percent,
        ls.updated_at,
        ls.updated_by,

        u.name AS updated_by_name

      FROM loyalty_settings ls

      LEFT JOIN "user" u
        ON u.id = ls.updated_by

      WHERE ls.id = 1

      LIMIT 1
    `;

    if (rows.length === 0) {
      return jsonError(
        "Loyalty programme settings not found.",
        404
      );
    }

    return jsonResponse({
      success: true,

      settings: formatSettings(rows[0]),
    });
  } catch (error) {
    console.error(
      "Loyalty settings retrieval failed:",
      error
    );

    return jsonError(
      "Unable to retrieve loyalty settings.",
      500
    );
  }
}

// ============================================
// PATCH: UPDATE LOYALTY SETTINGS
// ============================================

export async function PATCH(
  request: NextRequest
) {
  try {
    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

    const authorization =
      await verifySuperAdmin();

    if (!authorization.authorized) {
      return authorization.response;
    }

    // Read request body.

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        "Invalid JSON request.",
        400
      );
    }

    // Validate all settings.

    const validation =
      validateSettings(body);

    if (!validation.valid) {
      return jsonError(
        validation.error,
        400
      );
    }

    const settings = validation.settings;

    // Update the existing settings record.

    const rows = await sql`
      UPDATE loyalty_settings

      SET
        is_enabled =
          ${settings.isEnabled},

        spending_threshold =
          ${settings.spendingThreshold},

        points_per_threshold =
          ${settings.pointsPerThreshold},

        redemption_value =
          ${settings.redemptionValue},

        minimum_redemption_points =
          ${settings.minimumRedemptionPoints},

        maximum_discount_percent =
          ${settings.maximumDiscountPercent},

        updated_by =
          ${authorization.user.id},

        updated_at = NOW()

      WHERE id = 1

      RETURNING
        is_enabled,
        spending_threshold,
        points_per_threshold,
        redemption_value,
        minimum_redemption_points,
        maximum_discount_percent,
        updated_by,
        updated_at
    `;

    if (rows.length === 0) {
      return jsonError(
        "Loyalty programme settings not found.",
        404
      );
    }

    return jsonResponse({
      success: true,

      message:
        "Loyalty programme settings updated successfully.",

      settings: formatSettings({
        ...rows[0],

        updated_by_name:
          authorization.user.name,
      }),
    });
  } catch (error) {
    console.error(
      "Loyalty settings update failed:",
      error
    );

    return jsonError(
      "Unable to update loyalty settings.",
      500
    );
  }
}
