import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// TYPES
// ============================================

type OrderStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

const VALID_STATUSES = new Set<OrderStatus>([
  "pending",
  "confirmed",
  "completed",
  "cancelled",
]);

// ============================================
// RESPONSE HELPERS
// ============================================

function jsonError(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Vary": "Cookie",
      },
    }
  );
}

// ============================================
// GET — CUSTOMER ORDER HISTORY
// ============================================

export async function GET(request: NextRequest) {
  try {
    // ========================================
    // 1. VERIFY AUTHENTICATED CUSTOMER
    // ========================================

    const access = await getCurrentAccess();

    if (!access.user) {
      return jsonError(
        "Please sign in to view your orders.",
        401
      );
    }

    // Staff, Super Admin and inactive staff
    // must not access customer-only records.

    if (access.accountType !== "customer") {
      return jsonError(
        "Only customer accounts can access order history.",
        403
      );
    }

    const customerId = access.user.id;

    // ========================================
    // 2. READ QUERY PARAMETERS
    // ========================================

    const params = request.nextUrl.searchParams;

    const statusInput = params.get("status") ?? "all";

    let statusFilter: OrderStatus | null = null;

    if (statusInput !== "all") {
      if (!VALID_STATUSES.has(statusInput as OrderStatus)) {
        return jsonError(
          "Invalid order status filter.",
          400
        );
      }

      statusFilter = statusInput as OrderStatus;
    }

    // ========================================
    // 3. VALIDATE PAGINATION
    // ========================================

    const pageInput = params.get("page") ?? "1";
    const limitInput = params.get("limit") ?? "10";

    if (
      !/^\d+$/.test(pageInput) ||
      !/^\d+$/.test(limitInput)
    ) {
      return jsonError(
        "Page and limit must be positive integers.",
        400
      );
    }

    const page = Number(pageInput);
    const limit = Number(limitInput);

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100000 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      return jsonError(
        "Page must be between 1 and 100000, and limit between 1 and 50.",
        400
      );
    }

    const offset = (page - 1) * limit;

    // ========================================
    // 4. FETCH CUSTOMER'S OWN ORDERS
    // ========================================

    // SECURITY:
    // Every database query filters by the
    // authenticated customer's user ID.
    //
    // The browser cannot supply or override
    // this user ID.

    const [orderRows, countRows, statusRows] =
      await Promise.all([
        sql`
          SELECT
            o.id,
            o.status::text AS status,
            o.subtotal,
            o.discount_amount,
            o.total,
            o.created_at,
            o.updated_at,

            COALESCE(
              (
                SELECT json_agg(
                  json_build_object(
                    'id', oi.id,
                    'menuItemId', oi.menu_item_id,
                    'name', oi.item_name,
                    'unitPrice', oi.unit_price,
                    'quantity', oi.quantity,
                    'lineTotal',
                      oi.unit_price * oi.quantity
                  )
                  ORDER BY oi.id
                )
                FROM order_items oi
                WHERE oi.order_id = o.id
              ),
              '[]'::json
            ) AS items

          FROM orders o

          WHERE o.user_id = ${customerId}

            AND (
              ${statusFilter}::text IS NULL
              OR o.status::text = ${statusFilter}::text
            )

          ORDER BY
            o.created_at DESC,
            o.id DESC

          LIMIT ${limit}
          OFFSET ${offset}
        `,

        sql`
          SELECT COUNT(*)::int AS total_count

          FROM orders

          WHERE user_id = ${customerId}

            AND (
              ${statusFilter}::text IS NULL
              OR status::text = ${statusFilter}::text
            )
        `,

        sql`
          SELECT
            status::text AS status,
            COUNT(*)::int AS count

          FROM orders

          WHERE user_id = ${customerId}

          GROUP BY status
        `,
      ]);

    // ========================================
    // 5. CALCULATE ORDER STATISTICS
    // ========================================

    const statusCounts: Record<OrderStatus, number> = {
      pending: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
    };

    for (const row of statusRows) {
      const status = String(row.status);

      if (VALID_STATUSES.has(status as OrderStatus)) {
        statusCounts[status as OrderStatus] = Number(
          row.count
        );
      }
    }

    const totalCount = Number(
      countRows[0]?.total_count ?? 0
    );

    const totalPages = Math.ceil(totalCount / limit);

    // ========================================
    // 6. RETURN CUSTOMER ORDER HISTORY
    // ========================================

    return NextResponse.json(
      {
        success: true,

        customer: {
          name: access.user.name,
          email: access.user.email,
        },

        orders: orderRows,

        pagination: {
          page,
          limit,
          total: totalCount,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },

        statistics: {
          total:
            statusCounts.pending +
            statusCounts.confirmed +
            statusCounts.completed +
            statusCounts.cancelled,

          pending: statusCounts.pending,
          confirmed: statusCounts.confirmed,
          completed: statusCounts.completed,
          cancelled: statusCounts.cancelled,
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
      "Customer order history error:",
      error
    );

    return jsonError(
      "Unable to retrieve your order history.",
      500
    );
  }
}