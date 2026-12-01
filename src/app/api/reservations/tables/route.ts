import {
  NextRequest,
  NextResponse,
} from "next/server";

import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// CONFIGURATION
// ============================================

const RESERVATION_MINUTES = 90;

const MIN_ADVANCE_MINUTES = 30;
const MAX_ADVANCE_DAYS = 30;

const TIMEZONE_OFFSET = "+05:00";

// ============================================
// TYPES
// ============================================

interface TableRow {
  id: string;
  table_number: number;
  capacity: number;
  is_active: boolean;
  is_available?: boolean;
}

interface CafeTable {
  id: string;
  tableNumber: number;
  capacity: number;
  isActive: boolean;
  isAvailable: boolean;
}

// ============================================
// ERROR RESPONSE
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
// DATE VALIDATION
// ============================================

function parseBookingDateTime(
  date: string,
  time: string
): Date | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):(00|30)$/.test(time)
  ) {
    return null;
  }

  const parsed = new Date(
    `${date}T${time}:00${TIMEZONE_OFFSET}`
  );

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  // Validate the calendar date and clock time.
  // Pakistan Standard Time is UTC+05:00.

  const pakistanTime = new Date(
    parsed.getTime() + 5 * 60 * 60 * 1000
  );

  const recoveredDate = pakistanTime
    .toISOString()
    .slice(0, 10);

  const recoveredTime = pakistanTime
    .toISOString()
    .slice(11, 16);

  if (
    recoveredDate !== date ||
    recoveredTime !== time
  ) {
    return null;
  }

  return parsed;
}

// ============================================
// FORMAT TABLE RESPONSE
// ============================================

function formatTable(
  row: TableRow
): CafeTable {
  return {
    id: row.id,
    tableNumber: Number(row.table_number),
    capacity: Number(row.capacity),
    isActive: row.is_active === true,
    isAvailable: row.is_available !== false,
  };
}

// ============================================
// GET — TABLE AVAILABILITY
// ============================================

export async function GET(
  request: NextRequest
) {
  try {
    const params = request.nextUrl.searchParams;

    const date = params.get("date");
    const time = params.get("time");
    const guestsInput = params.get("guests");

    // ========================================
    // 1. VALIDATE GUEST COUNT
    // ========================================

    let guests: number | null = null;

    if (guestsInput !== null) {
      if (!/^\d+$/.test(guestsInput)) {
        return jsonError(
          "Guest count must be a positive integer.",
          400
        );
      }

      guests = Number(guestsInput);

      if (
        !Number.isInteger(guests) ||
        guests < 1 ||
        guests > 20
      ) {
        return jsonError(
          "Guest count must be between 1 and 20.",
          400
        );
      }
    }

    // ========================================
    // 2. CHECK WHETHER DATE/TIME PROVIDED
    // ========================================

    const hasDate = date !== null;
    const hasTime = time !== null;

    if (hasDate !== hasTime) {
      return jsonError(
        "Provide both date and time to check availability.",
        400
      );
    }

    // ========================================
    // 3. NO DATE/TIME — LIST ACTIVE TABLES
    // ========================================

    // This also supports the initial version
    // of our reservation page, which loads
    // the table list without query parameters.

    if (!hasDate && !hasTime) {
      const rows = await sql`
        SELECT
          id,
          table_number,
          capacity,
          is_active

        FROM cafe_tables

        WHERE is_active = TRUE

          AND (
            ${guests}::integer IS NULL
            OR capacity >= ${guests}::integer
          )

        ORDER BY
          capacity ASC,
          table_number ASC
      `;

      const tables = (
        rows as unknown as TableRow[]
      ).map(formatTable);

      return NextResponse.json(
        {
          success: true,

          tables,

          total: tables.length,

          availabilityChecked: false,

          message:
            "Active café tables retrieved. Select a date and time to check availability.",
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // ========================================
    // 4. VALIDATE SELECTED DATE AND TIME
    // ========================================

    const start = parseBookingDateTime(
      date!,
      time!
    );

    if (!start) {
      return jsonError(
        "Invalid reservation date or time. Select a valid date and a 30-minute time slot.",
        400
      );
    }

    const now = Date.now();

    const minAllowed =
      now + MIN_ADVANCE_MINUTES * 60 * 1000;

    const maxAllowed =
      now +
      MAX_ADVANCE_DAYS * 24 * 60 * 60 * 1000;

    if (start.getTime() < minAllowed) {
      return jsonError(
        "Reservations must be at least 30 minutes in advance.",
        400
      );
    }

    if (start.getTime() > maxAllowed) {
      return jsonError(
        "Reservations can only be made up to 30 days in advance.",
        400
      );
    }

    // ========================================
    // 5. CALCULATE RESERVATION INTERVAL
    // ========================================

    const end = new Date(
      start.getTime() +
        RESERVATION_MINUTES * 60 * 1000
    );

    const startISO = start.toISOString();
    const endISO = end.toISOString();

    // ========================================
    // 6. CHECK ALL TABLES AGAINST BOOKINGS
    // ========================================

    // A reservation overlaps when:
    //
    // existing.start < requested.end
    // AND
    // existing.end > requested.start
    //
    // This uses half-open intervals [start,end),
    // so consecutive bookings are allowed.

    const rows = await sql`
      SELECT
        t.id,
        t.table_number,
        t.capacity,
        t.is_active,

        NOT EXISTS (
          SELECT 1

          FROM table_reservations r

          WHERE r.table_id = t.id
            AND r.status = 'confirmed'

            AND r.reservation_at <
              ${endISO}::timestamptz

            AND r.reservation_end_at >
              ${startISO}::timestamptz
        ) AS is_available

      FROM cafe_tables t

      WHERE t.is_active = TRUE

        AND (
          ${guests}::integer IS NULL
          OR t.capacity >= ${guests}::integer
        )

      ORDER BY
        t.capacity ASC,
        t.table_number ASC
    `;

    const tables = (
      rows as unknown as TableRow[]
    ).map(formatTable);

    // ========================================
    // 7. CALCULATE AVAILABILITY STATISTICS
    // ========================================

    const availableTables = tables.filter(
      (table) => table.isAvailable
    );

    const unavailableTables = tables.filter(
      (table) => !table.isAvailable
    );

    // ========================================
    // 8. RETURN RESULT
    // ========================================

    return NextResponse.json(
      {
        success: true,

        tables,

        availabilityChecked: true,

        selection: {
          date,
          time,
          guests,
          durationMinutes: RESERVATION_MINUTES,
          startsAt: startISO,
          endsAt: endISO,
        },

        statistics: {
          totalTables: tables.length,
          availableTables: availableTables.length,
          reservedTables: unavailableTables.length,
        },

        message:
          availableTables.length > 0
            ? "Available tables retrieved successfully."
            : "No tables are available for the selected reservation time.",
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
      "Table availability lookup failed:",
      error
    );

    return jsonError(
      "Unable to retrieve table availability.",
      500
    );
  }
}