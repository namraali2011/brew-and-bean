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
    reservationId: z.string().uuid(),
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
// RESPONSE HELPERS
// ============================================

function jsonError(message: string, status: number, code?: string) {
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
      },
    }
  );
}

// ============================================
// SAME-ORIGIN VALIDATION
// ============================================

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

// ============================================
// TYPE DEFINITIONS
// ============================================

interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

interface ReservationRow {
  id: string;
  table_number: number;
  reservation_at: string;
  reservation_end_at: string;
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

// ============================================
// POST — PLACE CUSTOMER ORDER
// ============================================

export async function POST(request: NextRequest) {
  try {
    // ----------------------------------------
    // 1. VERIFY CUSTOMER SESSION
    // ----------------------------------------

    const access = await getCurrentAccess();

    if (!access.user) {
      return jsonError(
        "Please sign in before placing your order.",
        401
      );
    }

    // Only customer identities may place orders.
    // Staff and administrators have separate roles.

    if (access.accountType !== "customer") {
      return jsonError(
        "Only customer accounts can place orders.",
        403
      );
    }

    // ----------------------------------------
    // 2. VALIDATE REQUEST ORIGIN
    // ----------------------------------------

    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin.", 403);
    }

    // ----------------------------------------
    // 3. REQUIRE JSON CONTENT TYPE
    // ----------------------------------------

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

    // ----------------------------------------
    // 4. PARSE REQUEST BODY
    // ----------------------------------------

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        "Invalid JSON request body.",
        400
      );
    }

    const validation = orderSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid order data.",
          details: z.flattenError(
            validation.error
          ),
        },
        { status: 400 }
      );
    }

    const customerId = access.user.id;

    // Customer must explicitly choose the booking that receives this order.
    const reservationId = validation.data.reservationId;
    const reservationRows = await sql`
      SELECT r.id, t.table_number, r.reservation_at, r.reservation_end_at
      FROM table_reservations r
      INNER JOIN cafe_tables t ON t.id = r.table_id
      WHERE r.id = ${reservationId}
        AND r.user_id = ${customerId}
        AND r.status = 'confirmed'
        AND t.is_active = TRUE
        AND r.reservation_end_at > NOW()
      LIMIT 1
    `;

    if (reservationRows.length === 0) {
      return jsonError(
        "The selected reservation is unavailable, cancelled, expired, or does not belong to your account. Please choose another reservation.",
        409,
        "RESERVATION_INVALID"
      );
    }

    const reservation = reservationRows[0] as unknown as ReservationRow;
    const isPreOrder =
      Date.now() < new Date(reservation.reservation_at).getTime() - 30 * 60 * 1000;

    const requestedItems = validation.data.items;

    // ----------------------------------------
    // 5. VERIFY PRODUCTS BEFORE ORDERING
    // ----------------------------------------

    // This JSON includes only IDs and quantities.
    // It does not contain prices or totals.

    const itemsJson = JSON.stringify(requestedItems);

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

      WHERE m.is_available = true
        AND c.is_active = true
        AND m.price > 0
    `;

    if (availableItems.length !== requestedItems.length) {
      return jsonError(
        "One or more products are unavailable. Refresh your cart and try again.",
        409
      );
    }

    // ----------------------------------------
    // 6. CREATE ORDER AND ORDER ITEMS
    // ----------------------------------------

    // Prices are fetched again inside this SQL
    // statement to avoid trusting browser data.
    //
    // The order and its items are inserted in
    // one PostgreSQL statement, making the
    // database changes atomic.
    //
    // If any requested product is unavailable,
    // no order is created.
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
        SELECT r.id
        FROM table_reservations r
        JOIN cafe_tables t ON t.id = r.table_id
        WHERE r.id = ${reservation.id}
          AND r.user_id = ${customerId}
          AND r.status = 'confirmed'
          AND t.is_active = TRUE
          AND r.reservation_end_at > NOW()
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

        WHERE m.is_available = true
          AND c.is_active = true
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
          ${access.user.id},
          eligible.id,
          'pending'::order_status,
          totals.subtotal::integer,
          0,
          totals.subtotal::integer

        FROM totals
        CROSS JOIN eligible_reservation eligible

        WHERE totals.item_count = ${requestedItems.length}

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
        p.unit_price * p.quantity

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

    if (result.length !== 1) {
      return jsonError(
        "Your reservation is no longer eligible or a product has become unavailable. Refresh and try again.",
        409,
        "ORDER_NOT_CREATED"
      );
    }

    const order = result[0] as unknown as OrderRow;

    // ----------------------------------------
    // 7. RETURN ORDER CONFIRMATION
    // ----------------------------------------

    return NextResponse.json(
      {
        success: true,

        message:
          "Your order has been placed successfully.",

        order: {
          id: order.id,
          reservationId: order.reservation_id,
          status: order.status,
          subtotal: order.subtotal,
          discountAmount: order.discount_amount,
          total: order.total,
          createdAt: order.created_at,
          items: order.items,
        },
        isPreOrder,
        reservation: {
          id: reservation.id,
          tableNumber: Number(reservation.table_number),
          reservationAt: reservation.reservation_at,
          reservationEndAt: reservation.reservation_end_at,
        },
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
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
      500
    );
  }
}