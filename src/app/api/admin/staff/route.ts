import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  getCurrentUser,
  getStaffAccess,
} from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// VALIDATION
// ============================================

const createStaffSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must have at least 2 characters")
      .max(100),

    email: z
      .email("Enter a valid email address")
      .max(255)
      .transform((value) =>
        value.trim().toLowerCase()
      ),

    password: z
      .string()
      .min(12, "Password must contain at least 12 characters")
      .max(128)
      .regex(
        /[A-Z]/,
        "Password must contain an uppercase letter"
      )
      .regex(
        /[a-z]/,
        "Password must contain a lowercase letter"
      )
      .regex(
        /[0-9]/,
        "Password must contain a number"
      )
      .regex(
        /[^a-zA-Z0-9]/,
        "Password must contain a special character"
      ),

    roleId: z.string().uuid(),
  })
  .strict();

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

  const staff = await getStaffAccess(user.id);

  if (!staff?.isSuperAdmin) {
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

function isSameOrigin(
  request: NextRequest
): boolean {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  try {
    return (
      new URL(origin).origin === request.nextUrl.origin
    );
  } catch {
    return false;
  }
}

// ============================================
// GET — LIST STAFF ACCOUNTS
// ============================================

export async function GET() {
  try {
    const access = await authorizeSuperAdmin();

    if (!access.allowed) {
      return jsonError(
        access.message,
        access.status
      );
    }

    const staff = await sql`
      SELECT
        sm.id,
        sm.user_id,
        sm.role_id,
        sm.is_active,
        sm.created_at,

        u.name,
        u.email,

        sr.name AS role_name,
        sr.description AS role_description,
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

      ORDER BY
        sr.is_system_role DESC,
        sm.created_at DESC
    `;

    return NextResponse.json(
      {
        success: true,
        count: staff.length,
        staff,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Failed to retrieve staff:",
      error
    );

    return jsonError(
      "Unable to retrieve staff accounts.",
      500
    );
  }
}

// ============================================
// POST — CREATE STAFF ACCOUNT
// ============================================

export async function POST(
  request: NextRequest
) {
  try {
    // Step 1: Authorize Super Admin.
    const access = await authorizeSuperAdmin();

    if (!access.allowed) {
      return jsonError(
        access.message,
        access.status
      );
    }

    // Step 2: Verify origin.
    if (!isSameOrigin(request)) {
      return jsonError(
        "Invalid request origin.",
        403
      );
    }

    // Step 3: Validate content type.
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

    // Step 4: Parse request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        "Invalid JSON request body.",
        400
      );
    }

    // Step 5: Validate input.
    const validation =
      createStaffSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid staff account data.",
          details: z.flattenError(
            validation.error
          ),
        },
        { status: 400 }
      );
    }

    const {
      name,
      email,
      password,
      roleId,
    } = validation.data;

    // ========================================
    // STEP 6 — VERIFY ASSIGNED ROLE
    // ========================================

    // Staff cannot be assigned the protected
    // Super Admin system role through this API.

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
        "Selected staff role does not exist.",
        400
      );
    }

    if (roles[0].is_system_role === true) {
      return jsonError(
        "System roles cannot be assigned through this endpoint.",
        403
      );
    }

    if (roles[0].can_view_orders !== true) {
      return jsonError(
        "Staff roles must include orders.view permission.",
        400
      );
    }

    // ========================================
    // STEP 7 — CHECK EXISTING ACCOUNTS
    // ========================================

    // Never promote a customer account
    // into a staff account.

    const existingUsers = await sql`
      SELECT id
      FROM "user"
      WHERE LOWER(email) = ${email}
      LIMIT 1
    `;

    if (existingUsers.length > 0) {
      return jsonError(
        "This email is already registered. Use a different email for the staff account.",
        409
      );
    }

    // ========================================
    // STEP 8 — CREATE BETTER AUTH ACCOUNT
    // ========================================

    // Better Auth hashes and stores the password.
    // We do not manually insert password hashes.
    //
    // No session cookies are forwarded to the
    // administrator's browser.

    const created = await auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
      },
    });

    const newUserId = created.user?.id;

    if (!newUserId) {
      throw new Error(
        "Better Auth did not return a new user ID."
      );
    }

    // ========================================
    // STEP 9 — ASSIGN STAFF ROLE
    // ========================================

    // Use the generated Better Auth ID.
    //
    // Recheck the role during assignment.
    // Do not replace another account's role.

    const assignments = await sql`
      INSERT INTO staff_members (
        user_id,
        role_id,
        is_active
      )

      SELECT
        ${newUserId},
        sr.id,
        true

      FROM staff_roles sr

      WHERE sr.id = ${roleId}
        AND sr.is_system_role = false

        AND EXISTS (
          SELECT 1
          FROM role_permissions rp
          WHERE rp.role_id = sr.id
            AND rp.permission = 'orders.view'
        )

      ON CONFLICT (user_id)
      DO NOTHING

      RETURNING
        id,
        user_id,
        role_id,
        is_active,
        created_at
    `;

    if (assignments.length !== 1) {
      // Do not report success when role assignment
      // fails. Manual reconciliation is needed.
      //
      // Better Auth account creation and staff
      // assignment are separate operations.
      console.error(
        "Staff role assignment failed for new user:",
        newUserId
      );

      return jsonError(
        "The account was created, but staff access could not be assigned. Do not retry with the same email. Contact the administrator to reconcile the account.",
        500
      );
    }

    // ========================================
    // STEP 10 — RETURN SAFE RESPONSE
    // ========================================

    return NextResponse.json(
      {
        success: true,
        message:
          "Staff account created successfully.",

        staff: {
          id: assignments[0].id,
          userId: newUserId,
          name,
          email,
          roleId,
          roleName: roles[0].name,
          isActive: true,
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
      "Staff creation failed:",
      error
    );

    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23505"
    ) {
      return jsonError(
        "This email or staff assignment already exists.",
        409
      );
    }

    return jsonError(
      "Unable to create staff account. Check server logs before retrying.",
      500
    );
  }
}