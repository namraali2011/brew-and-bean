
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// TYPES
// ============================================

const VALID_STATUSES = [
  "confirmed",
  "completed",
  "cancelled",
] as const;

type ReservationStatus =
  (typeof VALID_STATUSES)[number];

interface ReservationRow {
  id: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  table_id: string;
  table_number: number;
  capacity: number;
  guest_count: number;
  reservation_at: string;
  reservation_end_at: string;
  status: ReservationStatus;
  created_at: string;
  updated_at: string;
}

interface StatisticsRow {
  total: number;
  confirmed: number;
  upcoming: number;
  in_progress: number;
  elapsed: number;
  completed: number;
  cancelled: number;
}

// ============================================
// VALIDATION
// ============================================

const cancelSchema = z
  .object({
    reservationId: z.string().uuid(),
    action: z.literal("cancel"),
  })
  .strict();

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
// SUPER ADMIN AUTHORIZATION
// ============================================

async function verifyAdmin() {
  const access = await getCurrentAccess();

  if (!access.user) {
    return {
      allowed: false as const,
      status: 401,
      error: "Please sign in as Super Administrator.",
    };
  }

  const isSuperAdmin =
    access.accountType === "admin" &&
    access.staff?.isActive === true &&
    access.staff?.isSuperAdmin === true;

  if (!isSuperAdmin) {
    return {
      allowed: false as const,
      status: 403,
      error:
        "Only the Super Administrator can manage reservations.",
    };
  }

  return {
    allowed: true as const,
    userId: access.user.id,
  };
}

// ============================================
// FORMAT RESERVATION
// ============================================

function formatReservation(
  row: ReservationRow
) {
  return {
    id: row.id,
    customerId: row.user_id,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    tableId: row.table_id,
    tableNumber: Number(row.table_number),
    tableCapacity: Number(row.capacity),
    guestCount: Number(row.guest_count),
    reservationAt: row.reservation_at,
    reservationEndAt: row.reservation_end_at,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ============================================
// GET — ALL CUSTOMER RESERVATIONS
// ============================================

export async function GET(
  request: NextRequest
) {
  try {
    const auth = await verifyAdmin();

    if (!auth.allowed) {
      return jsonError(
        auth.error,
        auth.status
      );
    }

    // ========================================
    // 1. VALIDATE FILTERS
    // ========================================

    const params =
      request.nextUrl.searchParams;

    const statusInput =
      params.get("status") ?? "all";

    if (
      statusInput !== "all" &&
      !VALID_STATUSES.includes(
        statusInput as ReservationStatus
      )
    ) {
      return jsonError(
        "Invalid reservation status.",
        400
      );
    }

    const statusFilter =
      statusInput === "all"
        ? null
        : statusInput;

    const dateInput = params.get("date");

    let dateFilter: string | null = null;

    if (dateInput) {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ) {
        return jsonError(
          "Date must use YYYY-MM-DD format.",
          400
        );
      }

      const parsed = new Date(
        `${dateInput}T00:00:00Z`
      );

      if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !==
          dateInput
      ) {
        return jsonError(
          "Invalid calendar date.",
          400
        );
      }

      dateFilter = dateInput;
    }

    const pageInput =
      params.get("page") ?? "1";

    const limitInput =
      params.get("limit") ?? "20";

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
      limit > 100
    ) {
      return jsonError(
        "Invalid pagination values.",
        400
      );
    }

    const offset =
      (page - 1) * limit;

    // ========================================
    // 2. RETRIEVE BOOKINGS
    // ========================================

    const [
      rows,
      countRows,
      statisticsRows,
    ] = await Promise.all([
      sql`
        SELECT
          r.id,
          r.user_id,
          u.name AS customer_name,
          u.email AS customer_email,

          r.table_id,
          t.table_number,
          t.capacity,

          r.guest_count,
          r.reservation_at,
          r.reservation_end_at,
          r.status,
          r.created_at,
          r.updated_at

        FROM table_reservations r

        INNER JOIN "user" u
          ON u.id = r.user_id

        INNER JOIN cafe_tables t
          ON t.id = r.table_id

        WHERE (
          ${statusFilter}::text IS NULL
          OR r.status = ${statusFilter}::text
        )

        AND (
          ${dateFilter}::text IS NULL
          OR (
            r.reservation_at
            AT TIME ZONE 'Asia/Karachi'
          )::date = ${dateFilter}::date
        )

        ORDER BY
          CASE
            WHEN r.status = 'confirmed'
              AND r.reservation_end_at > NOW()
              THEN 0

            WHEN r.status = 'confirmed'
              THEN 1

            WHEN r.status = 'completed'
              THEN 2

            ELSE 3
          END,

          r.reservation_at DESC,
          r.id DESC

        LIMIT ${limit}
        OFFSET ${offset}
      `,

      sql`
        SELECT
          COUNT(*)::int AS total_count

        FROM table_reservations r

        WHERE (
          ${statusFilter}::text IS NULL
          OR r.status = ${statusFilter}::text
        )

        AND (
          ${dateFilter}::text IS NULL
          OR (
            r.reservation_at
            AT TIME ZONE 'Asia/Karachi'
          )::date = ${dateFilter}::date
        )
      `,

      sql`
        SELECT
          COUNT(*)::int AS total,

          COUNT(*) FILTER (
            WHERE status = 'confirmed'
          )::int AS confirmed,

          COUNT(*) FILTER (
            WHERE status = 'confirmed'
              AND reservation_at > NOW()
          )::int AS upcoming,

          COUNT(*) FILTER (
            WHERE status = 'confirmed'
              AND reservation_at <= NOW()
              AND reservation_end_at > NOW()
          )::int AS in_progress,

          COUNT(*) FILTER (
            WHERE status = 'confirmed'
              AND reservation_end_at <= NOW()
          )::int AS elapsed,

          COUNT(*) FILTER (
            WHERE status = 'completed'
          )::int AS completed,

          COUNT(*) FILTER (
            WHERE status = 'cancelled'
          )::int AS cancelled

        FROM table_reservations
      `,
    ]);

    // ========================================
    // 3. FORMAT RESULTS
    // ========================================

    const total = Number(
      countRows[0]?.total_count ?? 0
    );

    const stats =
      statisticsRows[0] as
        | unknown as StatisticsRow
        | undefined;

    return NextResponse.json(
      {
        success: true,

        reservations: (
          rows as unknown as ReservationRow[]
        ).map(formatReservation),

        pagination: {
          page,
          limit,
          total,
          totalPages:
            Math.ceil(total / limit),
          hasNextPage:
            page * limit < total,
          hasPreviousPage:
            page > 1,
        },

        statistics: {
          total: Number(
            stats?.total ?? 0
          ),
          confirmed: Number(
            stats?.confirmed ?? 0
          ),
          upcoming: Number(
            stats?.upcoming ?? 0
          ),
          inProgress: Number(
            stats?.in_progress ?? 0
          ),
          elapsed: Number(
            stats?.elapsed ?? 0
          ),
          completed: Number(
            stats?.completed ?? 0
          ),
          cancelled: Number(
            stats?.cancelled ?? 0
          ),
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
      "Admin reservations GET failed:",
      error
    );

    return jsonError(
      "Unable to retrieve reservations.",
      500
    );
  }
}

// ============================================
// PATCH — SAFELY CANCEL RESERVATION
// ============================================

export async function PATCH(
  request: NextRequest
) {
  try {
    // ========================================
    // 1. VERIFY SUPER ADMIN
    // ========================================

    const auth = await verifyAdmin();

    if (!auth.allowed) {
      return jsonError(
        auth.error,
        auth.status
      );
    }

    // ========================================
    // 2. VALIDATE REQUEST
    // ========================================

    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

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
      cancelSchema.safeParse(body);

    if (!validation.success) {
      return jsonError(
        "Invalid cancellation request.",
        400
      );
    }

    const { reservationId } =
      validation.data;

    // ========================================
    // 3. CANCEL ONLY WHEN SAFE
    // ========================================

    // An active linked food order is one with:
    // - pending status, or
    // - confirmed status.
    //
    // Cancelled and completed food orders
    // do not block reservation cancellation.
    //
    // Check the order relationship directly
    // inside the UPDATE statement.
    //
    // This avoids a separate application-level
    // check followed by an unconditional UPDATE.

    const updated = await sql`
      UPDATE table_reservations r

      SET
        status = 'cancelled',
        updated_at = NOW()

      WHERE r.id = ${reservationId}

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

    // ========================================
    // 4. HANDLE REJECTED CANCELLATION
    // ========================================

    if (updated.length === 0) {
      const existing = await sql`
        SELECT
          r.id,
          r.status::text AS status,
          r.reservation_at,

          (
            SELECT COUNT(*)::int
            FROM orders o

            WHERE o.reservation_id = r.id
              AND o.status IN (
                'pending',
                'confirmed'
              )
          ) AS active_order_count

        FROM table_reservations r

        WHERE r.id = ${reservationId}

        LIMIT 1
      `;

      if (existing.length === 0) {
        return jsonError(
          "Reservation not found.",
          404,
          "RESERVATION_NOT_FOUND"
        );
      }

      const reservation = existing[0];

      const activeOrderCount = Number(
        reservation.active_order_count ?? 0
      );

      // Specific feedback for bookings
      // that have active food orders.

      if (activeOrderCount > 0) {
        return jsonError(
          `This reservation has ${activeOrderCount} pending or confirmed food order(s). Cancel those food orders first, then cancel the reservation.`,
          409,
          "ACTIVE_ORDERS_EXIST"
        );
      }

      if (
        reservation.status === "cancelled"
      ) {
        return jsonError(
          "This reservation has already been cancelled.",
          409,
          "ALREADY_CANCELLED"
        );
      }

      if (
        reservation.status === "completed"
      ) {
        return jsonError(
          "Completed reservations cannot be cancelled.",
          409,
          "RESERVATION_COMPLETED"
        );
      }

      return jsonError(
        "This reservation cannot be cancelled because it has already started or is no longer eligible.",
        409,
        "CANCELLATION_NOT_ALLOWED"
      );
    }

    // ========================================
    // 5. RETURN SUCCESS
    // ========================================

    return NextResponse.json(
      {
        success: true,

        message:
          "Reservation cancelled successfully. The table is now available for another booking.",

        reservation: {
          id: updated[0].id,
          status: updated[0].status,
          reservationAt:
            updated[0].reservation_at,
          reservationEndAt:
            updated[0].reservation_end_at,
          updatedAt:
            updated[0].updated_at,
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
      "Admin reservation cancellation failed:",
      error
    );

    return jsonError(
      "Unable to cancel reservation.",
      500
    );
  }
}
