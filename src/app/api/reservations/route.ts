import {
  NextRequest,
  NextResponse,
} from "next/server";

import { z } from "zod";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// CONFIGURATION
// ============================================

const RESERVATION_MINUTES = 90;
const MIN_ADVANCE_MINUTES = 30;
const MAX_ADVANCE_DAYS = 30;

// Pakistan Standard Time: UTC+05:00
// This café currently operates in Pakistan.

const TIMEZONE_OFFSET = "+05:00";

// ============================================
// VALIDATION
// ============================================

const reservationSchema = z
  .object({
    tableId: z.string().uuid(),

    date: z.string().regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "Date must be in YYYY-MM-DD format."
    ),

    time: z.string().regex(
      /^([01]\d|2[0-3]):(00|30)$/,
      "Select a time in 30-minute intervals."
    ),

    guestCount: z
      .number()
      .int()
      .min(1, "At least one guest is required.")
      .max(20, "Maximum 20 guests per booking."),
  })
  .strict();

const querySchema = z.object({
  status: z
    .enum([
      "all",
      "confirmed",
      "completed",
      "cancelled",
    ])
    .default("all"),

  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .default(1),
});

// ============================================
// RESPONSE HELPERS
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
        Vary: "Cookie",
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
// DATE AND TIME VALIDATION
// ============================================

function parseReservationDateTime(
  date: string,
  time: string
): Date | null {
  const parsed = new Date(
    `${date}T${time}:00${TIMEZONE_OFFSET}`
  );

  if (
    Number.isNaN(parsed.getTime())
  ) {
    return null;
  }

  // Reject invalid calendar dates that
  // JavaScript might otherwise normalise.
  //
  // Reconstruct the selected Pakistan date
  // from its UTC timestamp.

  const pakistanDate = new Date(
    parsed.getTime() + 5 * 60 * 60 * 1000
  );

  const actualDate = pakistanDate
    .toISOString()
    .slice(0, 10);

  const actualTime = pakistanDate
    .toISOString()
    .slice(11, 16);

  if (
    actualDate !== date ||
    actualTime !== time
  ) {
    return null;
  }

  return parsed;
}

// ============================================
// DATABASE ERROR HELPER
// ============================================

function databaseErrorCode(
  error: unknown
): string | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error
  ) {
    const value = (
      error as { code?: unknown }
    ).code;

    return typeof value === "string"
      ? value
      : null;
  }

  return null;
}

// ============================================
// POST — CREATE TABLE RESERVATION
// ============================================

export async function POST(
  request: NextRequest
) {
  try {
    // ----------------------------------------
    // 1. AUTHENTICATE CUSTOMER
    // ----------------------------------------

    const access = await getCurrentAccess();

    if (!access.user) {
      return jsonError(
        "Please log in before booking a table.",
        401
      );
    }

    if (access.accountType !== "customer") {
      return jsonError(
        "Only customer accounts can book tables.",
        403
      );
    }

    // ----------------------------------------
    // 2. VERIFY REQUEST ORIGIN
    // ----------------------------------------

    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

    // ----------------------------------------
    // 3. VALIDATE CONTENT TYPE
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
    // 4. PARSE REQUEST
    // ----------------------------------------

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        "Invalid JSON request.",
        400
      );
    }

    const validation =
      reservationSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid reservation details.",
          details: z.flattenError(
            validation.error
          ),
        },
        { status: 400 }
      );
    }

    const {
      tableId,
      date,
      time,
      guestCount,
    } = validation.data;

    // ----------------------------------------
    // 5. VALIDATE RESERVATION TIME
    // ----------------------------------------

    const reservationDate =
      parseReservationDateTime(date, time);

    if (!reservationDate) {
      return jsonError(
        "Please select a valid date and time.",
        400
      );
    }

    const now = new Date();

    const minAllowed = new Date(
      now.getTime() +
        MIN_ADVANCE_MINUTES * 60 * 1000
    );

    const maxAllowed = new Date(
      now.getTime() +
        MAX_ADVANCE_DAYS * 24 * 60 * 60 * 1000
    );

    if (reservationDate < minAllowed) {
      return jsonError(
        "Reservations must be made at least 30 minutes in advance.",
        400
      );
    }

    if (reservationDate > maxAllowed) {
      return jsonError(
        "Reservations can only be made up to 30 days in advance.",
        400
      );
    }

    const reservationEnd = new Date(
      reservationDate.getTime() +
        RESERVATION_MINUTES * 60 * 1000
    );

    const startISO = reservationDate.toISOString();
    const endISO = reservationEnd.toISOString();

    // ----------------------------------------
    // 6. VERIFY TABLE AND CAPACITY
    // ----------------------------------------

    const tables = await sql`
      SELECT
        id,
        table_number,
        capacity

      FROM cafe_tables

      WHERE id = ${tableId}
        AND is_active = TRUE

      LIMIT 1
    `;

    if (tables.length === 0) {
      return jsonError(
        "This table is unavailable.",
        404
      );
    }

    const table = tables[0];

    if (
      guestCount > Number(table.capacity)
    ) {
      return jsonError(
        `Table ${table.table_number} can accommodate a maximum of ${table.capacity} guests.`,
        400
      );
    }

    // ----------------------------------------
    // 7. CREATE RESERVATION
    // ----------------------------------------

    // Recheck table activity and capacity
    // inside the INSERT statement.
    //
    // PostgreSQL exclusion constraints
    // prevent overlapping confirmed bookings,
    // including simultaneous requests.

    let rows;

    try {
      rows = await sql`
        INSERT INTO table_reservations (
          user_id,
          table_id,
          reservation_at,
          reservation_end_at,
          guest_count,
          status
        )

        SELECT
          ${access.user.id},
          t.id,
          ${startISO}::timestamptz,
          ${endISO}::timestamptz,
          ${guestCount},
          'confirmed'

        FROM cafe_tables t

        WHERE t.id = ${tableId}
          AND t.is_active = TRUE
          AND t.capacity >= ${guestCount}

        RETURNING
          id,
          user_id,
          table_id,
          reservation_at,
          reservation_end_at,
          guest_count,
          status,
          created_at
      `;
    } catch (error) {
      const code = databaseErrorCode(error);

      // Exclusion constraint:
      // overlapping reservation intervals.
      //
      // Unique index:
      // identical starting time.

      if (code === "23P01" || code === "23505") {
        return jsonError(
          "This table is already reserved during the selected time. Please choose another table or time.",
          409
        );
      }

      throw error;
    }

    if (rows.length === 0) {
      return jsonError(
        "The selected table is no longer available.",
        409
      );
    }

    // ----------------------------------------
    // 8. RETURN CONFIRMATION
    // ----------------------------------------

    const reservation = rows[0];

    return NextResponse.json(
      {
        success: true,

        message:
          "Your table reservation has been confirmed.",

        reservation: {
          id: reservation.id,
          tableId: reservation.table_id,
          tableNumber: table.table_number,
          guestCount: reservation.guest_count,
          status: reservation.status,
          reservationAt:
            reservation.reservation_at,
          reservationEndAt:
            reservation.reservation_end_at,
          createdAt: reservation.created_at,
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
      "Table reservation creation failed:",
      error
    );

    return jsonError(
      "Unable to create the reservation. Please try again.",
      500
    );
  }
}

// ============================================
// GET — CUSTOMER RESERVATION HISTORY
// ============================================

export async function GET(
  request: NextRequest
) {
  try {
    // ----------------------------------------
    // 1. AUTHENTICATE CUSTOMER
    // ----------------------------------------

    const access = await getCurrentAccess();

    if (!access.user) {
      return jsonError(
        "Please log in to view reservations.",
        401
      );
    }

    if (access.accountType !== "customer") {
      return jsonError(
        "Only customers can access their reservation history.",
        403
      );
    }

    // ----------------------------------------
    // 2. READ QUERY PARAMETERS
    // ----------------------------------------

    const params =
      request.nextUrl.searchParams;

    const validation = querySchema.safeParse({
      status: params.get("status") ?? "all",
      page: params.get("page") ?? "1",
    });

    if (!validation.success) {
      return jsonError(
        "Invalid reservation filter or page number.",
        400
      );
    }

    const { status, page } = validation.data;

    const limit = 20;
    const offset = (page - 1) * limit;

    const statusFilter =
      status === "all" ? null : status;

    // ----------------------------------------
    // 3. FETCH CUSTOMER RESERVATIONS
    // ----------------------------------------

    const [reservationRows, countRows] =
      await Promise.all([
        sql`
          SELECT
            r.id,
            r.table_id,
            r.reservation_at,
            r.reservation_end_at,
            r.guest_count,
            r.status,
            r.created_at,

            t.table_number,
            t.capacity

          FROM table_reservations r

          INNER JOIN cafe_tables t
            ON t.id = r.table_id

          WHERE r.user_id = ${access.user.id}
            AND (
              ${statusFilter}::text IS NULL
              OR r.status = ${statusFilter}::text
            )

          ORDER BY
            r.reservation_at DESC,
            r.id DESC

          LIMIT ${limit}
          OFFSET ${offset}
        `,

        sql`
          SELECT
            COUNT(*)::int AS total_count

          FROM table_reservations r

          WHERE r.user_id = ${access.user.id}
            AND (
              ${statusFilter}::text IS NULL
              OR r.status = ${statusFilter}::text
            )
        `,
      ]);

    // ----------------------------------------
    // 4. RETURN RESULTS
    // ----------------------------------------

    const total = Number(
      countRows[0]?.total_count ?? 0
    );

    return NextResponse.json(
      {
        success: true,

        reservations: reservationRows.map(
          (reservation) => ({
            id: reservation.id,
            tableId: reservation.table_id,
            tableNumber:
              reservation.table_number,
            capacity: reservation.capacity,
            guestCount: reservation.guest_count,
            status: reservation.status,
            reservationAt:
              reservation.reservation_at,
            reservationEndAt:
              reservation.reservation_end_at,
            createdAt: reservation.created_at,
          })
        ),

        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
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
      "Customer reservations lookup failed:",
      error
    );

    return jsonError(
      "Unable to retrieve reservations.",
      500
    );
  }
}