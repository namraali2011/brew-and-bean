import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sql } from "@/lib/db";
import {
  getCurrentUser,
  getStaffAccess,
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

// ============================================
// VALIDATION
// ============================================

const uuidSchema = z.string().uuid();

const updateStaffSchema = z
  .object({
    roleId: z.string().uuid().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Provide at least one field to update."
  );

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
      },
    }
  );
}

function isForeignKeyError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "23503"
  );
}

// ============================================
// SUPER ADMIN AUTHORIZATION
// ============================================

async function authorizeSuperAdmin() {
  const user = await getCurrentUser();

  if (!user) {
    return {
      allowed: false as const,
      status: 401,
      message: "Authentication required.",
    };
  }

  const access = await getStaffAccess(user.id);

  if (!access?.isSuperAdmin) {
    return {
      allowed: false as const,
      status: 403,
      message: "Super Admin access required.",
    };
  }

  return {
    allowed: true as const,
    user,
  };
}

// ============================================
// SAME-ORIGIN VALIDATION
// ============================================

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (!origin) return false;

  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

// ============================================
// GET STAFF RECORD
// ============================================

async function getStaffRecord(id: string) {
  const rows = await sql`
    SELECT
      sm.id,
      sm.user_id,
      sm.role_id,
      sm.is_active,
      sm.created_at,

      u.name,
      u.email,

      sr.name AS role_name,
      sr.is_system_role,

      COALESCE(
        (
          SELECT json_agg(
            rp.permission
            ORDER BY rp.permission
          )
          FROM role_permissions rp
          WHERE rp.role_id = sm.role_id
        ),
        '[]'::json
      ) AS permissions

    FROM staff_members sm

    INNER JOIN "user" u
      ON u.id = sm.user_id

    INNER JOIN staff_roles sr
      ON sr.id = sm.role_id

    WHERE sm.id = ${id}
    LIMIT 1
  `;

  return rows[0] ?? null;
}

// ============================================
// REVOKE AUTHENTICATION SESSIONS
// ============================================

async function revokeSessions(userId: string) {
  // Better Auth's session table uses user_id.
  // Revoking sessions forces the user to
  // authenticate again.

  await sql`
    DELETE FROM "session"
    WHERE user_id = ${userId}
  `;
}

// ============================================
// PATCH — UPDATE STAFF
// ============================================

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // 1. Verify Super Admin authorization.
    const access = await authorizeSuperAdmin();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // 2. Validate origin.
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin.", 403);
    }

    // 3. Validate staff ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError("Invalid staff ID.", 400);
    }

    // 4. Require JSON.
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

    // 5. Parse request.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON request body.", 400);
    }

    // 6. Validate fields.
    const validation = updateStaffSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid staff data.",
          details: z.flattenError(validation.error),
        },
        { status: 400 }
      );
    }

    const { roleId, isActive } = validation.data;

    // 7. Check staff record.
    const existing = await getStaffRecord(id);

    if (!existing) {
      return jsonError("Staff account not found.", 404);
    }

    // 8. Protect system accounts.
    if (existing.is_system_role === true) {
      return jsonError(
        "System administrator accounts cannot be modified here.",
        403
      );
    }

    // 9. Prevent modifying your own account.
    if (existing.user_id === access.user.id) {
      return jsonError(
        "You cannot modify your own staff permissions.",
        403
      );
    }

    // 10. Validate the new role.
    if (roleId !== undefined) {
      const roles = await sql`
        SELECT
          sr.id,
          sr.name,
          sr.is_system_role,

          EXISTS (
            SELECT 1
            FROM role_permissions rp
            WHERE rp.role_id = sr.id
              AND rp.permission = 'orders.view'
          ) AS can_view_orders

        FROM staff_roles sr
        WHERE sr.id = ${roleId}
        LIMIT 1
      `;

      if (roles.length === 0) {
        return jsonError(
          "Selected role does not exist.",
          400
        );
      }

      if (roles[0].is_system_role === true) {
        return jsonError(
          "Cannot assign a system administrator role.",
          403
        );
      }

      if (roles[0].can_view_orders !== true) {
        return jsonError(
          "Staff roles must include orders.view permission.",
          400
        );
      }
    }

    // 11. Apply update.
    //
    // The role check is repeated within the
    // UPDATE statement to prevent assignment
    // of a system role through a race condition.

    const updateRole = roleId !== undefined;
    const updateActive = isActive !== undefined;

    const updated = await sql`
      UPDATE staff_members sm

      SET
        role_id = CASE
          WHEN ${updateRole}
          THEN ${roleId ?? null}::uuid
          ELSE sm.role_id
        END,

        is_active = CASE
          WHEN ${updateActive}
          THEN ${isActive ?? null}::boolean
          ELSE sm.is_active
        END

      WHERE sm.id = ${id}

        AND EXISTS (
          SELECT 1
          FROM staff_roles current_role
          WHERE current_role.id = sm.role_id
            AND current_role.is_system_role = false
        )

        AND (
          ${!updateRole}
          OR EXISTS (
            SELECT 1
            FROM staff_roles new_role
            WHERE new_role.id = ${roleId ?? null}::uuid
              AND new_role.is_system_role = false
              AND EXISTS (
                SELECT 1
                FROM role_permissions rp
                WHERE rp.role_id = new_role.id
                  AND rp.permission = 'orders.view'
              )
          )
        )

      RETURNING
        sm.id,
        sm.user_id,
        sm.role_id,
        sm.is_active
    `;

    if (updated.length !== 1) {
      return jsonError(
        "Staff update could not be completed. Please refresh and try again.",
        409
      );
    }

    // 12. Revoke sessions after role changes or
    // deactivation. This prevents an existing
    // login from retaining a stale role.
    //
    // This is a separate database operation.
    // A failure is reported rather than hidden.

    const roleChanged =
      roleId !== undefined &&
      roleId !== existing.role_id;

    const deactivated =
      isActive === false;

    if (roleChanged || deactivated) {
      await revokeSessions(String(updated[0].user_id));
    }

    // 13. Fetch updated record.
    const staff = await getStaffRecord(id);

    return NextResponse.json({
      success: true,
      message: deactivated
        ? "Staff account deactivated successfully."
        : "Staff account updated successfully.",
      staff,
    });
  } catch (error) {
    console.error("Staff PATCH failed:", error);

    if (isForeignKeyError(error)) {
      return jsonError(
        "The selected role is no longer available.",
        409
      );
    }

    return jsonError(
      "Unable to update staff account. Check server logs before retrying.",
      500
    );
  }
}

// ============================================
// DELETE — REMOVE STAFF ACCESS
// ============================================

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // 1. Verify Super Admin.
    const access = await authorizeSuperAdmin();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // 2. Validate origin.
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin.", 403);
    }

    // 3. Validate ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError("Invalid staff ID.", 400);
    }

    // 4. Retrieve staff.
    const existing = await getStaffRecord(id);

    if (!existing) {
      return jsonError("Staff account not found.", 404);
    }

    // 5. Protect Super Admin system accounts.
    if (existing.is_system_role === true) {
      return jsonError(
        "System administrator accounts cannot be removed.",
        403
      );
    }

    // 6. Prevent self-removal.
    if (existing.user_id === access.user.id) {
      return jsonError(
        "You cannot remove your own administrator access.",
        403
      );
    }

    // 7. Deactivate rather than deleting the
    // staff_members record.
    //
    // Keeping the record ensures this user
    // stays classified as a staff identity
    // and does not fall back to customer access.

    const removed = await sql`
      UPDATE staff_members sm
      SET is_active = false

      WHERE sm.id = ${id}

        AND EXISTS (
          SELECT 1
          FROM staff_roles sr
          WHERE sr.id = sm.role_id
            AND sr.is_system_role = false
        )

      RETURNING
        sm.id,
        sm.user_id,
        sm.role_id,
        sm.is_active
    `;

    if (removed.length !== 1) {
      return jsonError(
        "Staff account could not be deactivated.",
        409
      );
    }

    // 8. Invalidate existing sessions.
    await revokeSessions(String(removed[0].user_id));

    return NextResponse.json({
      success: true,
      message:
        "Staff access removed. Account deactivated and sessions revoked.",
      staff: {
        id: removed[0].id,
        userId: removed[0].user_id,
        isActive: false,
      },
    });
  } catch (error) {
    console.error("Staff DELETE failed:", error);

    return jsonError(
      "Unable to remove staff access. Check server logs before retrying.",
      500
    );
  }
}