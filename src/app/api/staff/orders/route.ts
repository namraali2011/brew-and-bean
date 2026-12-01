import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentAccess, hasPermission, STAFF_PERMISSIONS } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OrderStatus = "pending" | "confirmed" | "completed" | "cancelled";
const VALID_STATUSES = new Set<OrderStatus>(["pending", "confirmed", "completed", "cancelled"]);

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, {
    status,
    headers: { "Cache-Control": "no-store", Vary: "Cookie" },
  });
}

export async function GET(request: NextRequest) {
  try {
    const access = await getCurrentAccess();
    if (!access.user) return jsonError("Please sign in to view orders.", 401);

    const isSuperAdmin =
      access.accountType === "admin" &&
      access.staff?.isActive === true &&
      access.staff?.isSuperAdmin === true;
    const isActiveStaff =
      access.accountType === "staff" && access.staff?.isActive === true;

    if (!isSuperAdmin && !isActiveStaff) {
      return jsonError("Administrator or active staff access is required.", 403);
    }
    if (!isSuperAdmin && !hasPermission(access.staff, STAFF_PERMISSIONS.VIEW_ORDERS)) {
      return jsonError("You do not have permission to view orders.", 403);
    }

    const params = request.nextUrl.searchParams;
    const statusInput = params.get("status") ?? "all";
    if (statusInput !== "all" && !VALID_STATUSES.has(statusInput as OrderStatus)) {
      return jsonError("Invalid order status filter.", 400);
    }
    const statusFilter: string | null = statusInput === "all" ? null : statusInput;

    const pageInput = params.get("page") ?? "1";
    const limitInput = params.get("limit") ?? "20";
    if (!/^\d+$/.test(pageInput) || !/^\d+$/.test(limitInput)) {
      return jsonError("Page and limit must be positive integers.", 400);
    }
    const page = Number(pageInput);
    const limit = Number(limitInput);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return jsonError("Page must be 1–100000 and limit must be 1–100.", 400);
    }
    const offset = (page - 1) * limit;

    const [orderRows, countRows, statusRows] = await Promise.all([
      sql`
        SELECT
          o.id,
          o.user_id,
          o.status::text AS status,
          o.subtotal,
          o.discount_amount,
          o.total,
          o.created_at,
          o.updated_at,
          u.name AS customer_name,
          u.email AS customer_email,
          o.reservation_id,
          r.reservation_at,
          r.reservation_end_at,
          r.status::text AS reservation_status,
          t.table_number,
          CASE WHEN r.id IS NOT NULL
            THEN (o.created_at < r.reservation_at - INTERVAL '30 minutes')
            ELSE FALSE
          END AS is_pre_order,
          COALESCE(
            (
              SELECT json_agg(
                json_build_object(
                  'id', oi.id,
                  'menuItemId', oi.menu_item_id,
                  'name', oi.item_name,
                  'unitPrice', oi.unit_price,
                  'quantity', oi.quantity,
                  'lineTotal', oi.line_total
                ) ORDER BY oi.id
              )
              FROM order_items oi WHERE oi.order_id = o.id
            ), '[]'::json
          ) AS items
        FROM orders o
        INNER JOIN "user" u ON u.id = o.user_id
        LEFT JOIN table_reservations r ON r.id = o.reservation_id
        LEFT JOIN cafe_tables t ON t.id = r.table_id
        WHERE (${statusFilter}::text IS NULL OR o.status::text = ${statusFilter}::text)
        ORDER BY
          CASE
            WHEN o.status = 'pending' THEN 0
            WHEN o.status = 'confirmed' THEN 1
            WHEN o.status = 'completed' THEN 2
            ELSE 3
          END,
          o.created_at DESC, o.id DESC
        LIMIT ${limit} OFFSET ${offset}
      `,
      sql`
        SELECT COUNT(*)::int AS total_count
        FROM orders o
        WHERE (${statusFilter}::text IS NULL OR o.status::text = ${statusFilter}::text)
      `,
      sql`
        SELECT status::text AS status, COUNT(*)::int AS count
        FROM orders GROUP BY status
      `,
    ]);

    const statusCounts: Record<OrderStatus, number> = {
      pending: 0, confirmed: 0, completed: 0, cancelled: 0,
    };
    for (const row of statusRows) {
      const key = String(row.status) as OrderStatus;
      if (VALID_STATUSES.has(key)) statusCounts[key] = Number(row.count);
    }
    const totalCount = Number(countRows[0]?.total_count ?? 0);
    const permissions = {
      canView: true,
      canConfirm: isSuperAdmin || hasPermission(access.staff, STAFF_PERMISSIONS.CONFIRM_ORDERS),
      canComplete: isSuperAdmin || hasPermission(access.staff, STAFF_PERMISSIONS.COMPLETE_ORDERS),
      canCancel: isSuperAdmin || hasPermission(access.staff, STAFF_PERMISSIONS.CANCEL_ORDERS),
      canEditMenu: isSuperAdmin,
      canManageStaff: isSuperAdmin,
    };

    return NextResponse.json({
      success: true,
      orders: orderRows,
      pagination: {
        page, limit, total: totalCount,
        totalPages: Math.ceil(totalCount / limit),
        hasNextPage: page * limit < totalCount,
        hasPreviousPage: page > 1,
      },
      statistics: { total: Object.values(statusCounts).reduce((a, b) => a + b, 0), ...statusCounts },
      staff: {
        name: access.user.name,
        role: isSuperAdmin ? "Super Administrator" : access.staff?.roleName ?? "Staff",
        permissions,
      },
      accountType: isSuperAdmin ? "admin" : "staff",
    }, {
      status: 200,
      headers: { "Cache-Control": "no-store", Vary: "Cookie" },
    });
  } catch (error) {
    console.error("Failed to retrieve staff orders:", error);
    return jsonError("Unable to retrieve customer orders.", 500);
  }
}
