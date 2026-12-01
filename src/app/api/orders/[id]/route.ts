import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const orderIdSchema = z.string().uuid();

function jsonError(message: string, status: number, code?: string) {
  return NextResponse.json(
    { success: false, error: message, ...(code ? { code } : {}) },
    { status, headers: { "Cache-Control": "no-store", Vary: "Cookie" } }
  );
}

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

/**
 * Customers may cancel only their own PENDING food orders.
 * Confirmed orders must be handled by authorised staff.
 * An audit row is recorded in the same SQL statement as the status update.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const access = await getCurrentAccess();
    if (!access.user) {
      return jsonError("Please sign in to cancel your order.", 401, "LOGIN_REQUIRED");
    }
    if (access.accountType !== "customer") {
      return jsonError("Only customers can cancel their own orders.", 403, "CUSTOMER_ACCESS_REQUIRED");
    }
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin.", 403, "INVALID_ORIGIN");
    }

    const { id } = await context.params;
    if (!orderIdSchema.safeParse(id).success) {
      return jsonError("Invalid order ID.", 400, "INVALID_ORDER_ID");
    }

    // Request intentionally has no body: the server decides the target status.
    const customerId = access.user.id;
    const rows = await sql`
      WITH locked_order AS MATERIALIZED (
        SELECT id, status
        FROM orders
        WHERE id = ${id} AND user_id = ${customerId}
        FOR UPDATE
      ),
      updated_order AS (
        UPDATE orders o
        SET status = 'cancelled'::order_status,
            updated_at = NOW()
        FROM locked_order previous
        WHERE o.id = previous.id
          AND previous.status = 'pending'::order_status
        RETURNING o.id, o.status, o.updated_at
      ),
      audit_entry AS (
        INSERT INTO order_status_history (
          order_id, previous_status, new_status, changed_by, reason
        )
        SELECT updated.id, previous.status, updated.status,
               ${customerId}, 'Cancelled by customer before staff confirmation.'
        FROM updated_order updated
        INNER JOIN locked_order previous ON previous.id = updated.id
        RETURNING id
      )
      SELECT updated.id, updated.status::text AS status, updated.updated_at,
             (SELECT COUNT(*)::int FROM audit_entry) AS audit_count
      FROM updated_order updated
    `;

    if (rows.length === 0) {
      const current = await sql`
        SELECT status::text AS status
        FROM orders
        WHERE id = ${id} AND user_id = ${customerId}
        LIMIT 1
      `;
      if (current.length === 0) {
        return jsonError("Order not found.", 404, "ORDER_NOT_FOUND");
      }
      if (current[0].status === "cancelled") {
        return jsonError("This order is already cancelled.", 409, "ALREADY_CANCELLED");
      }
      return jsonError(
        "This order has already been confirmed or completed. Please contact café staff for assistance.",
        409,
        "ORDER_NOT_CANCELLABLE"
      );
    }

    if (Number(rows[0].audit_count) !== 1) {
      throw new Error("Order cancellation audit entry was not created.");
    }

    return NextResponse.json(
      {
        success: true,
        message: "Your order has been cancelled. You may now cancel its table reservation if no other active orders are linked to it.",
        order: {
          id: rows[0].id,
          status: rows[0].status,
          updatedAt: rows[0].updated_at,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store", Vary: "Cookie" } }
    );
  } catch (error) {
    console.error("Customer order cancellation failed:", error);
    return jsonError("Unable to cancel the order. Please try again.", 500, "CANCELLATION_FAILED");
  }
}
