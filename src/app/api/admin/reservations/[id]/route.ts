
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

const uuidSchema = z.string().uuid();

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
// PATCH — CUSTOMER CANCELS RESERVATION
// ============================================

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // 1. Authentication
    const access = await getCurrentAccess();

    if (!access.user) {
      return jsonError(
        "Please sign in to cancel your reservation.",
        401,
        "LOGIN_REQUIRED"
      );
    }

    if (access.accountType !== "customer") {
      return jsonError(
        "Only customer accounts can use this feature.",
        403,
        "CUSTOMER_ACCESS_REQUIRED"
      );
    }

    const customerId = access.user.id;

    // 2. Same-origin protection
    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

    // 3. Validate reservation ID
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError(
        "Invalid reservation ID.",
        400
      );
    }

    // 4. Check ownership
    const reservations = await sql`
      SELECT
        id,
        status,
        reservation_at

      FROM table_reservations

      WHERE id = ${id}
        AND user_id = ${customerId}

      LIMIT 1
    `;

    if (reservations.length === 0) {
      return jsonError(
        "Reservation not found.",
        404,
        "RESERVATION_NOT_FOUND"
      );
    }

    const reservation = reservations[0];

    if (reservation.status === "cancelled") {
      return jsonError(
        "This reservation has already been cancelled.",
        409,
        "ALREADY_CANCELLED"
      );
    }

    if (reservation.status !== "confirmed") {
      return jsonError(
        "Only confirmed reservations can be cancelled.",
        409,
        "CANCELLATION_NOT_ALLOWED"
      );
    }

    if (
      new Date(
        String(reservation.reservation_at)
      ).getTime() <= Date.now()
    ) {
      return jsonError(
        "You cannot cancel a reservation that has already started.",
        409,
        "RESERVATION_STARTED"
      );
    }

    // 5. Cancel only when no active food
    // orders are linked to this reservation.
    //
    // This is checked again directly in
    // the database UPDATE condition.
    //
    // Existing order statuses:
    // pending, confirmed, completed, cancelled
    //
    // Pending and confirmed orders block
    // cancellation.
    //
    // Completed and cancelled orders do not.

    const result = await sql`
      UPDATE table_reservations r

      SET
        status = 'cancelled',
        updated_at = NOW()

      WHERE r.id = ${id}
        AND r.user_id = ${customerId}
        AND r.status = 'confirmed'
        AND r.reservation_at > NOW()

        AND NOT EXISTS (
          SELECT 1
          FROM orders o

          WHERE o.reservation_id = r.id

            AND o.status IN (
              'pending',
              'confirmed'
            )
        )

      RETURNING
        r.id,
        r.status,
        r.reservation_at,
        r.reservation_end_at,
        r.updated_at
    `;

    if (result.length === 0) {
      // Find out whether active orders
      // are blocking the cancellation.

      const activeOrders = await sql`
        SELECT
          COUNT(*)::int AS total

        FROM orders

        WHERE reservation_id = ${id}
          AND status IN (
            'pending',
            'confirmed'
          )
      `;

      const activeCount = Number(
        activeOrders[0]?.total ?? 0
      );

      if (activeCount > 0) {
        return jsonError(
          `This reservation has ${activeCount} active food order(s). Please cancel those orders before cancelling the table reservation.`,
          409,
          "ACTIVE_ORDERS_EXIST"
        );
      }

      return jsonError(
        "The reservation could not be cancelled. It may have already started or changed status. Refresh your reservations and try again.",
        409,
        "CANCELLATION_NOT_ALLOWED"
      );
    }

    // 6. Success
    return NextResponse.json(
      {
        success: true,

        message:
          "Your table reservation has been cancelled successfully.",

        reservation: {
          id: result[0].id,
          status: result[0].status,
          reservationAt:
            result[0].reservation_at,
          reservationEndAt:
            result[0].reservation_end_at,
          updatedAt:
            result[0].updated_at,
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
      "Customer reservation cancellation failed:",
      error
    );

    return jsonError(
      "Unable to cancel your reservation. Please try again.",
      500,
      "CANCELLATION_FAILED"
    );
  }
}
