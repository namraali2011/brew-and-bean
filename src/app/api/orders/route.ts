
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// VALIDATION
// ============================================

const orderSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            menuItemId: z.string().uuid(),

            quantity: z
              .number()
              .int()
              .min(1)
              .max(20),
          })
          .strict()
      )
      .min(1, "Your cart is empty.")
      .max(30, "Maximum 30 different items per order.")
      .refine(
        (items) =>
          new Set(
            items.map((item) => item.menuItemId)
          ).size === items.length,
        "Duplicate products are not allowed."
      ),
  })
  .strict();

// ============================================
// TYPES
// ============================================

interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

interface OrderRow {
  id: string;
  status: string;
  subtotal: number;
  discount_amount: number;
  total: number;
  created_at: string;
  reservation_id: string;
  items: OrderItem[];
}

interface ReservationRow {
  id: string;
  table_number: number;
  reservation_at: string;
  reservation_end_at: string;
}

// ============================================
// RESPONSE HELPERS
// ============================================

function jsonError(
  message: string,
  status: number,
  code?: string
) {
  return NextResponse.json(
    {
      success: false,
      error: message,
      ...(code ? { code } : {}),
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

// ============================================
// SAME-ORIGIN PROTECTION
// ============================================

function isSameOrigin(
  request: NextRequest
): boolean {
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
// POST — CREATE ORDER / PRE-ORDER
// ============================================

export async function POST(
  request: NextRequest
) {
  try {
    // ========================================
    // 1. VERIFY CUSTOMER SESSION
    // ========================================

    const access = await getCurrentAccess();

    if (!access.user) {
      return jsonError(
        "Please sign in before placing your order.",
        401,
        "LOGIN_REQUIRED"
      );
    }

    if (access.accountType !== "customer") {
      return jsonError(
        "Only customer accounts can place orders.",
        403,
        "CUSTOMER_ACCESS_REQUIRED"
      );
    }

    const customerId = access.user.id;

    // ========================================
    // 2. VERIFY REQUEST ORIGIN
    // ========================================

    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

    // ========================================
    // 3. VERIFY CONTENT TYPE
    // ========================================

    const contentType =
      request.headers.get("content-type") ?? "";

    if (
      !contentType
        .toLowerCase()
        .includes("application/json")
    ) {
      return jsonError(
        "Content-Type must be application/json.",
        415
      );
    }

    // ========================================
    // 4. PARSE AND VALIDATE REQUEST
    // ========================================

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        "Invalid JSON request body.",
        400
      );
    }

    const validation =
      orderSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid order data.",
          details: z.flattenError(
            validation.error
          ),
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const requestedItems =
      validation.data.items;

    const itemsJson =
      JSON.stringify(requestedItems);

    // ========================================
    // 5. FIND CUSTOMER RESERVATION
    // ========================================

    // Both currently active bookings and
    // future bookings are eligible.
    //
    // The reservation must:
    // - Belong to this customer
    // - Be confirmed
    // - Have an end time in the future
    // - Be associated with an active table
    //
    // When several bookings exist, select
    // the one ending soonest.
    //
    // The selected reservation will be
    // checked again inside the atomic
    // order-creation SQL statement.

    const reservationRows = await sql`
      SELECT
        r.id,
        t.table_number,
        r.reservation_at,
        r.reservation_end_at

      FROM table_reservations r

      INNER JOIN cafe_tables t
        ON t.id = r.table_id

      WHERE r.user_id = ${customerId}
        AND r.status = 'confirmed'
        AND t.is_active = TRUE
        AND r.reservation_end_at > NOW()

      ORDER BY
        r.reservation_at ASC,
        r.id ASC

      LIMIT 1
    `;

    if (reservationRows.length === 0) {
      return jsonError(
        "A confirmed table reservation is required before placing an order. Please reserve a table first.",
        403,
        "RESERVATION_REQUIRED"
      );
    }

    const selectedReservation =
      reservationRows[0] as unknown as ReservationRow;

    // ========================================
    // 6. VERIFY MENU ITEMS
    // ========================================

    // Prices and availability are fetched
    // from NeonDB, not trusted from the cart.

    const availableItems = await sql`
      WITH requested AS (
        SELECT
          item."menuItemId"::uuid AS menu_item_id,
          item.quantity::integer AS quantity

        FROM jsonb_to_recordset(
          ${itemsJson}::jsonb
        ) AS item(
          "menuItemId" text,
          quantity integer
        )
      )

      SELECT
        r.menu_item_id,
        r.quantity,
        m.name,
        m.price

      FROM requested r

      INNER JOIN menu_items m
        ON m.id = r.menu_item_id

      INNER JOIN categories c
        ON c.id = m.category_id

      WHERE m.is_available = TRUE
        AND c.is_active = TRUE
        AND m.price > 0
    `;

    if (
      availableItems.length !==
      requestedItems.length
    ) {
      return jsonError(
        "One or more products are unavailable. Refresh your cart and try again.",
        409,
        "PRODUCT_UNAVAILABLE"
      );
    }

    // ========================================
    // 7. CREATE ORDER WITH RESERVATION LINK
    // ========================================

    // This statement:
    // 1. Revalidates the reservation
    // 2. Recalculates prices from the database
    // 3. Creates the order with reservation_id
    // 4. Creates the order items
    //
    // The writes are part of one statement.
    // If an item insertion fails, the order
    // creation also rolls back.
    //
    // Prices are stored in paisa:
    // PKR 450 = 45000.

    const result = await sql`
      WITH requested AS MATERIALIZED (
        SELECT
          item."menuItemId"::uuid AS menu_item_id,
          item.quantity::integer AS quantity

        FROM jsonb_to_recordset(
          ${itemsJson}::jsonb
        ) AS item(
          "menuItemId" text,
          quantity integer
        )
      ),

      eligible_reservation AS MATERIALIZED (
        SELECT
          r.id,
          r.reservation_at,
          r.reservation_end_at

        FROM table_reservations r

        INNER JOIN cafe_tables t
          ON t.id = r.table_id

        WHERE r.id = ${selectedReservation.id}
          AND r.user_id = ${customerId}
          AND r.status = 'confirmed'
          AND t.is_active = TRUE
          AND r.reservation_end_at > NOW()

        LIMIT 1

        FOR SHARE OF r
      ),

      priced_items AS MATERIALIZED (
        SELECT
          r.menu_item_id,
          r.quantity,
          m.name AS item_name,
          m.price AS unit_price

        FROM requested r

        INNER JOIN menu_items m
          ON m.id = r.menu_item_id

        INNER JOIN categories c
          ON c.id = m.category_id

        WHERE m.is_available = TRUE
          AND c.is_active = TRUE
          AND m.price > 0
      ),

      totals AS (
        SELECT
          COUNT(*)::integer AS item_count,

          COALESCE(
            SUM(
              unit_price::bigint * quantity
            ),
            0
          )::bigint AS subtotal

        FROM priced_items
      ),

      new_order AS (
        INSERT INTO orders (
          user_id,
          reservation_id,
          status,
          subtotal,
          discount_amount,
          total
        )

        SELECT
          ${customerId},
          eligible.id,
          'pending'::order_status,
          totals.subtotal::integer,
          0,
          totals.subtotal::integer

        FROM totals

        CROSS JOIN eligible_reservation eligible

        WHERE totals.item_count =
          ${requestedItems.length}
          AND totals.subtotal > 0
          AND totals.subtotal <= 2000000000

        RETURNING
          id,
          reservation_id,
          status,
          subtotal,
          discount_amount,
          total,
          created_at
      ),

      new_items AS (
        INSERT INTO order_items (
          order_id,
          menu_item_id,
          item_name,
          unit_price,
          quantity,
          line_total
        )

        SELECT
          o.id,
          p.menu_item_id,
          p.item_name,
          p.unit_price,
          p.quantity,
          (
            p.unit_price::bigint * p.quantity
          )::integer

        FROM new_order o

        CROSS JOIN priced_items p

        RETURNING
          id,
          order_id,
          menu_item_id,
          item_name,
          unit_price,
          quantity,
          line_total
      )

      SELECT
        o.id,
        o.reservation_id,
        o.status::text AS status,
        o.subtotal,
        o.discount_amount,
        o.total,
        o.created_at,

        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', i.id,
                'menuItemId', i.menu_item_id,
                'name', i.item_name,
                'unitPrice', i.unit_price,
                'quantity', i.quantity,
                'lineTotal', i.line_total
              )
              ORDER BY i.id
            )

            FROM new_items i
            WHERE i.order_id = o.id
          ),
          '[]'::json
        ) AS items

      FROM new_order o
    `;

    // ========================================
    // 8. HANDLE FAILED INSERTION
    // ========================================

    if (result.length !== 1) {
      return jsonError(
        "Your reservation is no longer eligible or a menu item is unavailable. Refresh and try again.",
        409,
        "ORDER_NOT_CREATED"
      );
    }

    const order =
      result[0] as unknown as OrderRow;

    // ========================================
    // 9. RETURN CONFIRMATION
    // ========================================

    // An order linked to a future reservation
    // is an advance pre-order.
    //
    // Ordering within 30 minutes before the
    // reservation start is treated as a
    // regular order for UI presentation.

    const startsAt = new Date(
      selectedReservation.reservation_at
    ).getTime();

    const preorder =
      Date.now() <
      startsAt - 30 * 60 * 1000;

    return NextResponse.json(
      {
        success: true,

        message: preorder
          ? "Your pre-order has been placed successfully."
          : "Your order has been placed successfully.",

        order: {
          id: order.id,
          reservationId: order.reservation_id,
          status: order.status,
          subtotal: order.subtotal,
          discountAmount:
            order.discount_amount,
          total: order.total,
          createdAt: order.created_at,
          isPreOrder: preorder,
          items: order.items,
        },

        reservation: {
          id: selectedReservation.id,
          tableNumber: Number(
            selectedReservation.table_number
          ),
          reservationAt:
            selectedReservation.reservation_at,
          reservationEndAt:
            selectedReservation.reservation_end_at,
        },
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
          Vary: "Cookie",
        },
      }
    );
  } catch (error) {
    console.error(
      "Customer order creation failed:",
      error
    );

    return jsonError(
      "Unable to place your order. Please try again.",
      500,
      "ORDER_FAILED"
    );
  }
}
