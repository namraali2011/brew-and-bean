
import { NextRequest, NextResponse } from "next/server";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

// ============================================
// CONFIGURATION
// ============================================

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = [
  "regular_customer",
  "loyalty_member",
] as const;

type CustomerRole = (typeof ALLOWED_ROLES)[number];

const PAGE_SIZE = 25;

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

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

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
// CUSTOMER ROLE VALIDATION
// ============================================

function isCustomerRole(
  value: unknown
): value is CustomerRole {
  return (
    typeof value === "string" &&
    ALLOWED_ROLES.some(
      (role) => role === value
    )
  );
}

// ============================================
// GET: LIST CUSTOMERS
// ============================================

export async function GET(
  request: NextRequest
) {
  try {
    const authorization =
      await verifySuperAdmin();

    if (!authorization.authorized) {
      return authorization.response;
    }

    const searchParams =
      request.nextUrl.searchParams;

    const search = (
      searchParams.get("search") || ""
    ).trim().slice(0, 100);

    const role =
      searchParams.get("role") || "all";

    const requestedPage = Number(
      searchParams.get("page") || "1"
    );

    if (
      role !== "all" &&
      !isCustomerRole(role)
    ) {
      return jsonError(
        "Invalid customer role filter.",
        400
      );
    }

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
    const offset = (page - 1) * PAGE_SIZE;

    // ========================================
    // CUSTOMER LIST
    // ========================================

    // LEFT JOIN allows older customer accounts
    // without initialized profiles to appear
    // as Regular Customers.
    //
    // Staff and Super Admin accounts are
    // always excluded.

    const customers = await sql`
      SELECT
        u.id AS user_id,
        u.name,
        u.email,
        u.email_verified,

        COALESCE(
          cr.name,
          'regular_customer'
        ) AS role_name,

        COALESCE(
          cr.display_name,
          'Regular Customer'
        ) AS display_name,

        COALESCE(
          cp.loyalty_points,
          0
        )::TEXT AS loyalty_points,

        COALESCE(
          cp.lifetime_points_earned,
          0
        )::TEXT AS lifetime_points_earned,

        COALESCE(
          cp.lifetime_points_redeemed,
          0
        )::TEXT AS lifetime_points_redeemed,

        cp.loyalty_joined_at,

        u.created_at AS registered_at,

        (
          SELECT COUNT(*)::INTEGER
          FROM orders o
          WHERE o.user_id = u.id
        ) AS total_orders,

        (
          SELECT COUNT(*)::INTEGER
          FROM orders o
          WHERE o.user_id = u.id
            AND o.status = 'completed'
        ) AS completed_orders

      FROM "user" u

      LEFT JOIN customer_profiles cp
        ON cp.user_id = u.id

      LEFT JOIN customer_roles cr
        ON cr.id = cp.role_id

      WHERE NOT EXISTS (
        SELECT 1
        FROM staff_members sm
        WHERE sm.user_id = u.id
      )

      AND (
        ${search} = ''
        OR STRPOS(
          LOWER(u.name),
          LOWER(${search})
        ) > 0
        OR STRPOS(
          LOWER(u.email),
          LOWER(${search})
        ) > 0
      )

      AND (
        ${role} = 'all'
        OR COALESCE(
          cr.name,
          'regular_customer'
        ) = ${role}
      )

      ORDER BY u.created_at DESC, u.id

      LIMIT ${PAGE_SIZE}
      OFFSET ${offset}
    `;

    // ========================================
    // FILTERED CUSTOMER COUNT
    // ========================================

    const countRows = await sql`
      SELECT COUNT(*)::INTEGER AS total

      FROM "user" u

      LEFT JOIN customer_profiles cp
        ON cp.user_id = u.id

      LEFT JOIN customer_roles cr
        ON cr.id = cp.role_id

      WHERE NOT EXISTS (
        SELECT 1
        FROM staff_members sm
        WHERE sm.user_id = u.id
      )

      AND (
        ${search} = ''
        OR STRPOS(
          LOWER(u.name),
          LOWER(${search})
        ) > 0
        OR STRPOS(
          LOWER(u.email),
          LOWER(${search})
        ) > 0
      )

      AND (
        ${role} = 'all'
        OR COALESCE(
          cr.name,
          'regular_customer'
        ) = ${role}
      )
    `;

    const total = Number(
      countRows[0]?.total || 0
    );

    // ========================================
    // DASHBOARD STATISTICS
    // ========================================

    const statsRows = await sql`
      SELECT
        COUNT(*)::INTEGER
          AS total_customers,

        COUNT(*) FILTER (
          WHERE COALESCE(
            cr.name,
            'regular_customer'
          ) = 'regular_customer'
        )::INTEGER AS regular_customers,

        COUNT(*) FILTER (
          WHERE cr.name = 'loyalty_member'
        )::INTEGER AS loyalty_members,

        COALESCE(
          SUM(cp.loyalty_points),
          0
        )::TEXT AS total_loyalty_points

      FROM "user" u

      LEFT JOIN customer_profiles cp
        ON cp.user_id = u.id

      LEFT JOIN customer_roles cr
        ON cr.id = cp.role_id

      WHERE NOT EXISTS (
        SELECT 1
        FROM staff_members sm
        WHERE sm.user_id = u.id
      )
    `;

    return jsonResponse({
      success: true,

      customers,

      statistics: statsRows[0],

      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages: Math.max(
          1,
          Math.ceil(total / PAGE_SIZE)
        ),
      },

      filters: {
        search,
        role,
      },
    });
  } catch (error) {
    console.error(
      "Admin customer retrieval failed:",
      error
    );

    return jsonError(
      "Unable to retrieve customers.",
      500
    );
  }
}

// ============================================
// PATCH: UPDATE CUSTOMER MEMBERSHIP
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

    // ========================================
    // VALIDATE REQUEST BODY
    // ========================================

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        "Invalid request body.",
        400
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return jsonError(
        "Invalid request body.",
        400
      );
    }

    const {
      userId,
      role,
    } = body as Record<string, unknown>;

    if (
      typeof userId !== "string" ||
      !userId.trim() ||
      userId.length > 255
    ) {
      return jsonError(
        "Valid customer ID is required.",
        400
      );
    }

    if (!isCustomerRole(role)) {
      return jsonError(
        "Invalid customer role.",
        400
      );
    }

    // Prevent unexpected fields such as
    // loyaltyPoints from being accepted.

    const allowedFields = [
      "userId",
      "role",
    ];

    if (
      Object.keys(body).some(
        (key) => !allowedFields.includes(key)
      )
    ) {
      return jsonError(
        "Unsupported request fields.",
        400
      );
    }

    // ========================================
    // UPDATE MEMBERSHIP
    // ========================================

    // The INSERT handles missing profiles.
    // ON CONFLICT updates existing profiles
    // without modifying loyalty balances.
    //
    // The first loyalty membership date
    // is preserved after downgrades.

    const updatedRows = await sql`
      INSERT INTO customer_profiles (
        user_id,
        role_id,
        loyalty_joined_at
      )

      SELECT
        u.id,
        cr.id,

        CASE
          WHEN cr.name = 'loyalty_member'
            THEN NOW()
          ELSE NULL
        END

      FROM "user" u

      CROSS JOIN customer_roles cr

      WHERE u.id = ${userId}

        AND cr.name = ${role}

        AND NOT EXISTS (
          SELECT 1
          FROM staff_members sm
          WHERE sm.user_id = u.id
        )

      ON CONFLICT (user_id)
      DO UPDATE SET

        role_id = EXCLUDED.role_id,

        loyalty_joined_at = COALESCE(
          customer_profiles.loyalty_joined_at,
          EXCLUDED.loyalty_joined_at
        ),

        updated_at = NOW()

      RETURNING
        user_id,
        role_id,

        loyalty_points::TEXT
          AS loyalty_points,

        lifetime_points_earned::TEXT
          AS lifetime_points_earned,

        lifetime_points_redeemed::TEXT
          AS lifetime_points_redeemed,

        loyalty_joined_at,
        updated_at
    `;

    if (updatedRows.length === 0) {
      return jsonError(
        "Customer account or role not found.",
        404
      );
    }

    const profile = updatedRows[0];

    return jsonResponse({
      success: true,

      message:
        role === "loyalty_member"
          ? "Customer assigned Loyalty Member role."
          : "Customer assigned Regular Customer role.",

      customer: {
        ...profile,

        role_name: role,

        display_name:
          role === "loyalty_member"
            ? "Loyalty Member"
            : "Regular Customer",
      },
    });
  } catch (error) {
    console.error(
      "Customer membership update failed:",
      error
    );

    return jsonError(
      "Unable to update customer membership.",
      500
    );
  }
}
