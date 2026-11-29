import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import {
  getCurrentUser,
  getStaffAccess,
} from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Permissions available to custom staff roles.
// Menu management and role management are deliberately excluded.
const ALLOWED_PERMISSIONS = [
  "orders.view",
  "orders.confirm",
  "orders.complete",
  "orders.cancel",
] as const;

const roleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(
      /^[a-zA-Z][a-zA-Z0-9 _-]*$/,
      "Use letters, numbers, spaces, hyphens or underscores."
    ),

  description: z
    .string()
    .trim()
    .max(500)
    .optional(),

  permissions: z
    .array(z.enum(ALLOWED_PERMISSIONS))
    .min(1)
    .max(ALLOWED_PERMISSIONS.length)
    .refine(
      (items) => new Set(items).size === items.length,
      "Duplicate permissions are not allowed."
    ),
}).strict();

function errorResponse(
  message: string,
  status: number
) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    { status }
  );
}

// Check the current session and database role.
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

// Prevent browser requests from other origins.
function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (!origin) return false;

  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

// GET /api/admin/roles
// Retrieve staff roles and their permissions.
export async function GET() {
  try {
    const access = await authorizeAdmin();

    if (!access.allowed) {
      return errorResponse(access.message, access.status);
    }

    const roles = await sql`
      SELECT
        sr.id,
        sr.name,
        sr.description,
        sr.is_system_role,
        sr.created_at,

        COALESCE(
          (
            SELECT json_agg(
              rp.permission
              ORDER BY rp.permission
            )
            FROM role_permissions rp
            WHERE rp.role_id = sr.id
          ),
          '[]'::json
        ) AS permissions,

        (
          SELECT COUNT(*)::int
          FROM staff_members sm
          WHERE sm.role_id = sr.id
        ) AS staff_count

      FROM staff_roles sr
      ORDER BY
        sr.is_system_role DESC,
        sr.name ASC
    `;

    return NextResponse.json(
      {
        success: true,
        count: roles.length,
        roles,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Role GET error:", error);

    return errorResponse(
      "Unable to retrieve staff roles.",
      500
    );
  }
}

// POST /api/admin/roles
// Create a custom role and assign permissions.
export async function POST(request: NextRequest) {
  try {
    const access = await authorizeAdmin();

    if (!access.allowed) {
      return errorResponse(access.message, access.status);
    }

    if (!isSameOrigin(request)) {
      return errorResponse("Invalid request origin.", 403);
    }

    const contentType =
      request.headers.get("content-type") ?? "";

    if (!contentType.includes("application/json")) {
      return errorResponse(
        "Content-Type must be application/json.",
        415
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON body.", 400);
    }

    const parsed = roleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid role data.",
          details: z.flattenError(parsed.error),
        },
        { status: 400 }
      );
    }

    const { name, description, permissions } = parsed.data;

    // Keep role names in a consistent format.
    const roleName = name
      .toLowerCase()
      .trim()
      .replace(/[\s-]+/g, "_");

    // System role names cannot be recreated.
    const reservedNames = [
      "super_admin",
      "admin",
      "customer",
      "user",
    ];

    if (reservedNames.includes(roleName)) {
      return errorResponse(
        "This role name is reserved.",
        400
      );
    }

    // Store permissions as a JSON array for the SQL CTE.
    const permissionsJson = JSON.stringify(permissions);

    // One statement creates both the role and permissions.
    // PostgreSQL executes the statement atomically.
    const created = await sql`
      WITH new_role AS (
        INSERT INTO staff_roles (
          name,
          description,
          is_system_role
        )
        VALUES (
          ${roleName},
          ${description || null},
          false
        )
        RETURNING
          id,
          name,
          description,
          is_system_role,
          created_at
      ),

      inserted_permissions AS (
        INSERT INTO role_permissions (
          role_id,
          permission
        )
        SELECT
          nr.id,
          p.permission
        FROM new_role nr
        CROSS JOIN LATERAL
          jsonb_array_elements_text(
            ${permissionsJson}::jsonb
          ) AS p(permission)
        RETURNING permission
      )

      SELECT
        nr.id,
        nr.name,
        nr.description,
        nr.is_system_role,
        nr.created_at,

        COALESCE(
          (
            SELECT json_agg(
              ip.permission
              ORDER BY ip.permission
            )
            FROM inserted_permissions ip
          ),
          '[]'::json
        ) AS permissions

      FROM new_role nr
    `;

    if (created.length !== 1) {
      return errorResponse(
        "Unable to create staff role.",
        500
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Staff role created successfully.",
        role: created[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Role POST error:", error);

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
      "Unable to create staff role.",
      500
    );
  }
}