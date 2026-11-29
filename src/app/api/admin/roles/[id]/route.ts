import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sql } from "@/lib/db";
import {
  getCurrentUser,
  getStaffAccess,
} from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ==========================================
// TYPES
// ==========================================

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

// ==========================================
// ALLOWED STAFF PERMISSIONS
// ==========================================

// Staff can only receive order-related permissions.
// Menu, staff and role management remain Super Admin only.

const ALLOWED_PERMISSIONS = [
  "orders.view",
  "orders.confirm",
  "orders.complete",
  "orders.cancel",
] as const;

// ==========================================
// VALIDATION SCHEMAS
// ==========================================

const uuidSchema = z.string().uuid();

const updateRoleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Role name must contain at least 2 characters")
      .max(100, "Role name is too long")
      .regex(
        /^[a-zA-Z][a-zA-Z0-9 _-]*$/,
        "Use letters, numbers, spaces, hyphens or underscores."
      )
      .optional(),

    description: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional(),

    permissions: z
      .array(z.enum(ALLOWED_PERMISSIONS))
      .min(1, "At least one permission is required")
      .max(ALLOWED_PERMISSIONS.length)
      .refine(
        (permissions) =>
          new Set(permissions).size === permissions.length,
        "Duplicate permissions are not allowed."
      )
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Provide at least one field to update."
  );

// ==========================================
// RESPONSE HELPER
// ==========================================

function errorResponse(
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

// ==========================================
// SAME-ORIGIN VALIDATION
// ==========================================

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  try {
    const parsedOrigin = new URL(origin);

    return parsedOrigin.origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

// ==========================================
// SUPER ADMIN AUTHORIZATION
// ==========================================

async function authorizeAdmin() {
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

// ==========================================
// ROLE NAME NORMALIZATION
// ==========================================

function normalizeRoleName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
}

const RESERVED_ROLE_NAMES = [
  "super_admin",
  "admin",
  "customer",
  "user",
];

// ==========================================
// PATCH — UPDATE STAFF ROLE
// ==========================================

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // Step 1: Verify Super Admin.
    const access = await authorizeAdmin();

    if (!access.allowed) {
      return errorResponse(
        access.message,
        access.status
      );
    }

    // Step 2: Verify request origin.
    if (!isSameOrigin(request)) {
      return errorResponse(
        "Invalid request origin.",
        403
      );
    }

    // Step 3: Validate role ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return errorResponse(
        "Invalid role ID.",
        400
      );
    }

    // Step 4: Require JSON.
    const contentType =
      request.headers.get("content-type") ?? "";

    if (
      !contentType
        .toLowerCase()
        .includes("application/json")
    ) {
      return errorResponse(
        "Content-Type must be application/json.",
        415
      );
    }

    // Step 5: Parse request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "Invalid JSON request body.",
        400
      );
    }

    // Step 6: Validate submitted fields.
    const validation = updateRoleSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid role data.",
          details: z.flattenError(validation.error),
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Step 7: Check role existence and type.
    const existing = await sql`
      SELECT
        id,
        name,
        is_system_role
      FROM staff_roles
      WHERE id = ${id}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return errorResponse(
        "Staff role not found.",
        404
      );
    }

    // System roles must never be modified.
    if (existing[0].is_system_role === true) {
      return errorResponse(
        "System roles cannot be modified.",
        403
      );
    }

    // Step 8: Normalize and validate role name.
    let normalizedName: string | null = null;

    if (data.name !== undefined) {
      normalizedName = normalizeRoleName(data.name);

      if (
        RESERVED_ROLE_NAMES.includes(normalizedName)
      ) {
        return errorResponse(
          "This role name is reserved.",
          400
        );
      }

      const duplicates = await sql`
        SELECT id
        FROM staff_roles
        WHERE name = ${normalizedName}
          AND id <> ${id}
        LIMIT 1
      `;

      if (duplicates.length > 0) {
        return errorResponse(
          "Another role already uses this name.",
          409
        );
      }
    }

    // Step 9: Update the role and its permissions.
    //
    // A single PostgreSQL transaction ensures
    // that all changes succeed or fail together.
    //
    // Permissions are replaced only when supplied.

    const updateName = data.name !== undefined;
    const updateDescription =
      data.description !== undefined;
    const updatePermissions =
      data.permissions !== undefined;

    const permissionsJson = JSON.stringify(
      data.permissions ?? []
    );

    const results = await sql.transaction([
      sql`
        UPDATE staff_roles
        SET
          name = CASE
            WHEN ${updateName}
            THEN ${normalizedName}
            ELSE name
          END,

          description = CASE
            WHEN ${updateDescription}
            THEN ${data.description ?? null}
            ELSE description
          END

        WHERE id = ${id}
          AND is_system_role = false

        RETURNING
          id,
          name,
          description,
          is_system_role,
          created_at
      `,

      sql`
        DELETE FROM role_permissions
        WHERE role_id = ${id}
          AND ${updatePermissions}
          AND EXISTS (
            SELECT 1
            FROM staff_roles
            WHERE id = ${id}
              AND is_system_role = false
          )
      `,

      sql`
        INSERT INTO role_permissions (
          role_id,
          permission
        )

        SELECT
          sr.id,
          p.permission

        FROM staff_roles sr

        CROSS JOIN LATERAL
          jsonb_array_elements_text(
            ${permissionsJson}::jsonb
          ) AS p(permission)

        WHERE sr.id = ${id}
          AND sr.is_system_role = false
          AND ${updatePermissions}

        ON CONFLICT (role_id, permission)
        DO NOTHING

        RETURNING permission
      `,
    ]);

    const updatedRole = results[0];

    if (updatedRole.length !== 1) {
      return errorResponse(
        "Role could not be updated.",
        409
      );
    }

    // Step 10: Retrieve the final permissions.
    const permissions = await sql`
      SELECT permission
      FROM role_permissions
      WHERE role_id = ${id}
      ORDER BY permission ASC
    `;

    return NextResponse.json({
      success: true,
      message: "Staff role updated successfully.",
      role: {
        ...updatedRole[0],
        permissions: permissions.map(
          (row) => row.permission
        ),
      },
    });
  } catch (error) {
    console.error("Role PATCH error:", error);

    // PostgreSQL unique constraint violation.
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23505"
    ) {
      return errorResponse(
        "A role with this name already exists.",
        409
      );
    }

    return errorResponse(
      "Unable to update staff role.",
      500
    );
  }
}

// ==========================================
// DELETE — REMOVE CUSTOM STAFF ROLE
// ==========================================

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // Step 1: Verify Super Admin access.
    const access = await authorizeAdmin();

    if (!access.allowed) {
      return errorResponse(
        access.message,
        access.status
      );
    }

    // Step 2: Check request origin.
    if (!isSameOrigin(request)) {
      return errorResponse(
        "Invalid request origin.",
        403
      );
    }

    // Step 3: Validate role ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return errorResponse(
        "Invalid role ID.",
        400
      );
    }

    // Step 4: Check role existence.
    const existing = await sql`
      SELECT
        id,
        name,
        is_system_role
      FROM staff_roles
      WHERE id = ${id}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return errorResponse(
        "Staff role not found.",
        404
      );
    }

    // Step 5: Protect system roles.
    if (existing[0].is_system_role === true) {
      return errorResponse(
        "System roles cannot be deleted.",
        403
      );
    }

    // Step 6: Delete only if no staff member
    // is assigned to this role.
    //
    // role_permissions records are deleted
    // automatically through ON DELETE CASCADE.
    //
    // The staff_members foreign key provides
    // additional protection against concurrent
    // assignments.

    const deleted = await sql`
      DELETE FROM staff_roles
      WHERE id = ${id}
        AND is_system_role = false

        AND NOT EXISTS (
          SELECT 1
          FROM staff_members
          WHERE role_id = ${id}
        )

      RETURNING
        id,
        name
    `;

    if (deleted.length === 0) {
      return errorResponse(
        "This role is assigned to staff members. Reassign their roles before deleting it.",
        409
      );
    }

    return NextResponse.json({
      success: true,
      message: "Staff role deleted successfully.",
      deletedRole: deleted[0],
    });
  } catch (error) {
    console.error("Role DELETE error:", error);

    // Foreign key violation.
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23503"
    ) {
      return errorResponse(
        "This role is still assigned to staff members.",
        409
      );
    }

    return errorResponse(
      "Unable to delete staff role.",
      500
    );
  }
}