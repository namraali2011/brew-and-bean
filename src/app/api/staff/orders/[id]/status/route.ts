import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sql } from "@/lib/db";

import {
  getCurrentAccess,
  hasPermission,
  STAFF_PERMISSIONS,
} from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// TYPES
// ============================================

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

type OrderStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

type TargetStatus =
  | "confirmed"
  | "completed"
  | "cancelled";

// ============================================
// VALIDATION
// ============================================

const uuidSchema = z.string().uuid();

const statusSchema = z
  .object({
    status: z.enum([
      "confirmed",
      "completed",
      "cancelled",
    ]),

    reason: z
      .string()
      .trim()
      .max(500, "Reason cannot exceed 500 characters.")
      .optional(),
  })
  .strict()
  .superRefine((data, context) => {
    if (
      data.status === "cancelled" &&
      (!data.reason || data.reason.length < 5)
    ) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message:
          "Cancellation requires a reason of at least 5 characters.",
      });
    }
  });

// ============================================
// RESPONSE HELPER
// ============================================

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
      },
    }
  );
}

// ============================================
// SAME-ORIGIN VALIDATION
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
// REQUIRED PERMISSION
// ============================================

function getRequiredPermission(
  status: TargetStatus
) {
  switch (status) {
    case "confirmed":
      return STAFF_PERMISSIONS.CONFIRM_ORDERS;

    case "completed":
      return STAFF_PERMISSIONS.COMPLETE_ORDERS;

    case "cancelled":
      return STAFF_PERMISSIONS.CANCEL_ORDERS;
  }
}

// ============================================
// VALID ORDER TRANSITIONS
// ============================================

function isValidTransition(
  current: OrderStatus,
  target: TargetStatus
): boolean {
  if (
    current === "completed" ||
    current === "cancelled"
  ) {
    return false;
  }

  if (target === "confirmed") {
    return current === "pending";
  }

  if (target === "completed") {
    return current === "confirmed";
  }

  if (target === "cancelled") {
    return (
      current === "pending" ||
      current === "confirmed"
    );
  }

  return false;
}

// ============================================
// PATCH — UPDATE ORDER STATUS
// ============================================

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // ========================================
    // 1. VERIFY AUTHENTICATION
    // ========================================

    const access = await getCurrentAccess();

    if (!access.user) {
      return jsonError(
        "Authentication required.",
        401
      );
    }

    // ========================================
    // 2. IDENTIFY ACCOUNT ROLE
    // ========================================

    const isSuperAdmin =
      access.accountType === "admin" &&
      access.staff?.isActive === true &&
      access.staff?.isSuperAdmin === true;

    const isActiveStaff =
      access.accountType === "staff" &&
      access.staff?.isActive === true;

    // Only active Super Admin and active
    // staff accounts may reach this endpoint.

    if (!isSuperAdmin && !isActiveStaff) {
      return jsonError(
        "Administrator or active staff access is required.",
        403
      );
    }

    // ========================================
    // 3. CHECK VIEW PERMISSION
    // ========================================

    if (
      !isSuperAdmin &&
      !hasPermission(
        access.staff,
        STAFF_PERMISSIONS.VIEW_ORDERS
      )
    ) {
      return jsonError(
        "You do not have permission to access orders.",
        403
      );
    }

    // ========================================
    // 4. VALIDATE REQUEST ORIGIN
    // ========================================

    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

    // ========================================
    // 5. VALIDATE ORDER ID
    // ========================================

    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError(
        "Invalid order ID.",
        400
      );
    }

    // ========================================
    // 6. REQUIRE JSON CONTENT TYPE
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
    // 7. PARSE REQUEST BODY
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

    const validation = statusSchema.safeParse(
      body
    );

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid order status request.",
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

    const { status, reason } = validation.data;

    // ========================================
    // 8. VERIFY ACTION PERMISSION
    // ========================================

    const requiredPermission =
      getRequiredPermission(status);

    // Super Admin can perform all order
    // operations.
    //
    // Regular staff require the exact
    // permission assigned to their role.

    if (
      !isSuperAdmin &&
      !hasPermission(
        access.staff,
        requiredPermission
      )
    ) {
      return jsonError(
        `You do not have permission to mark orders as ${status}.`,
        403
      );
    }

    // ========================================
    // 9. CHECK ORDER EXISTENCE
    // ========================================

    const existingOrders = await sql`
      SELECT
        o.id,
        o.status::text AS status,
        o.reservation_id,
        r.reservation_at,
        r.status AS reservation_status

      FROM orders o

      LEFT JOIN table_reservations r
        ON r.id = o.reservation_id

      WHERE o.id = ${id}

      LIMIT 1
    `;

    if (existingOrders.length === 0) {
      return jsonError(
        "Order not found.",
        404
      );
    }

    const currentStatus = String(
      existingOrders[0].status
    ) as OrderStatus;

    if (
      !isValidTransition(
        currentStatus,
        status
      )
    ) {
      return jsonError(
        `Cannot change order from ${currentStatus} to ${status}.`,
        409
      );
    }

    // Block premature completion of advance pre-orders.
    // Legacy orders without reservation_id keep the
    // original completion workflow.
    if (status === "completed" && existingOrders[0].reservation_id) {
      if (existingOrders[0].reservation_status !== "confirmed") {
        return jsonError(
          "The linked table reservation is not confirmed. This order cannot be completed.",
          409
        );
      }

      const reservationStart = new Date(
        String(existingOrders[0].reservation_at)
      ).getTime();

      if (!Number.isFinite(reservationStart)) {
        return jsonError(
          "The linked reservation time is invalid. Please review the booking.",
          409
        );
      }

      const completionOpens = reservationStart - 30 * 60 * 1000;

      if (Date.now() < completionOpens) {
        return NextResponse.json(
          {
            success: false,
            code: "PREORDER_TOO_EARLY",
            error:
              "This pre-order can only be completed starting 30 minutes before the table reservation.",
            completionAvailableAt: new Date(completionOpens).toISOString(),
          },
          { status: 409, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    // ========================================
    // 10. UPDATE ORDER AND AUDIT HISTORY
    // ========================================

    // Both database writes happen in a
    // single PostgreSQL statement.
    //
    // If the history insert fails, the
    // order update also fails.
    //
    // A conditional status transition
    // prevents invalid changes.

    const result = await sql`
      WITH locked_order AS MATERIALIZED (
        SELECT
          o.id,
          o.status,
          o.reservation_id,
          r.reservation_at,
          r.status AS reservation_status

        FROM orders o

        LEFT JOIN table_reservations r
          ON r.id = o.reservation_id

        WHERE o.id = ${id}

        FOR UPDATE OF o
      ),

      updated_order AS (
        UPDATE orders o

        SET
          status = ${status}::order_status,
          updated_at = NOW()

        FROM locked_order previous

        WHERE o.id = previous.id

          AND (
            (
              ${status} = 'confirmed'
              AND previous.status = 'pending'
            )

            OR (
              ${status} = 'completed'
              AND previous.status = 'confirmed'
              AND (
                previous.reservation_id IS NULL
                OR (
                  previous.reservation_status = 'confirmed'
                  AND previous.reservation_at <=
                    NOW() + INTERVAL '30 minutes'
                )
              )
            )

            OR (
              ${status} = 'cancelled'
              AND previous.status IN (
                'pending',
                'confirmed'
              )
            )
          )

        RETURNING
          o.id,
          o.status,
          o.updated_at
      ),

      audit_entry AS (
        INSERT INTO order_status_history (
          order_id,
          previous_status,
          new_status,
          changed_by,
          reason
        )

        SELECT
          updated.id,
          previous.status,
          updated.status,
          ${access.user.id},
          ${reason ?? null}

        FROM updated_order updated

        INNER JOIN locked_order previous
          ON previous.id = updated.id

        RETURNING id
      )

      SELECT
        updated.id,
        updated.status::text AS status,
        updated.updated_at,

        (
          SELECT COUNT(*)::int
          FROM audit_entry
        ) AS audit_count

      FROM updated_order updated
    `;

    // ========================================
    // 11. HANDLE CONCURRENT CHANGES
    // ========================================

    if (result.length === 0) {
      return jsonError(
        "This order has changed, or its pre-order completion window is not yet open. Refresh the orders list.",
        409
      );
    }

    // ========================================
    // 12. RETURN UPDATED ORDER
    // ========================================

    return NextResponse.json(
      {
        success: true,

        message:
          status === "confirmed"
            ? "Order confirmed successfully."
            : status === "completed"
              ? "Order completed successfully."
              : "Order cancelled successfully.",

        order: {
          id: result[0].id,
          status: result[0].status,
          updatedAt: result[0].updated_at,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Order status update failed:",
      error
    );

    return jsonError(
      "Unable to update order status. Check server logs for details.",
      500
    );
  }
}