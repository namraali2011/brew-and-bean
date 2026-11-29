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
// VALIDATION SCHEMAS
// ==========================================

const uuidSchema = z.string().uuid();

const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(100, "Category name is too long")
      .optional(),

    description: z
      .string()
      .trim()
      .max(1000)
      .nullable()
      .optional(),

    sortOrder: z
      .number()
      .int()
      .min(0)
      .max(10000)
      .optional(),

    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided"
  );

// ==========================================
// RESPONSE HELPERS
// ==========================================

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

// ==========================================
// SECURITY — SUPER ADMIN AUTHORIZATION
// ==========================================

async function checkAdminAccess() {
  const user = await getCurrentUser();

  if (!user) {
    return {
      allowed: false as const,
      status: 401,
      message: "Authentication required",
    };
  }

  const staff = await getStaffAccess(user.id);

  if (!staff?.isSuperAdmin) {
    return {
      allowed: false as const,
      status: 403,
      message: "Super Admin permission required",
    };
  }

  return {
    allowed: true as const,
    user,
  };
}

// ==========================================
// SECURITY — SAME ORIGIN VALIDATION
// ==========================================

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  try {
    const requestOrigin = new URL(origin);

    return (
      requestOrigin.origin === request.nextUrl.origin &&
      requestOrigin.protocol.startsWith("http")
    );
  } catch {
    return false;
  }
}

// ==========================================
// SLUG GENERATOR
// ==========================================

function generateSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

// ==========================================
// PATCH — UPDATE CATEGORY
// ==========================================

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // 1. Verify Super Admin permissions.
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // 2. Validate request origin.
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin", 403);
    }

    // 3. Validate category ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError("Invalid category ID", 400);
    }

    // 4. Validate content type.
    const contentType =
      request.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      return jsonError(
        "Content-Type must be application/json",
        415
      );
    }

    // 5. Parse JSON body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body", 400);
    }

    // 6. Validate submitted fields.
    const validation = updateCategorySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid category data",
          details: z.flattenError(validation.error),
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    // 7. Check category existence.
    const existing = await sql`
      SELECT id, name, slug
      FROM categories
      WHERE id = ${id}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return jsonError("Category not found", 404);
    }

    // 8. Generate slug if name changes.
    let newSlug: string | null = null;

    if (data.name !== undefined) {
      newSlug = generateSlug(data.name);

      if (!newSlug) {
        return jsonError(
          "Invalid category name for URL slug",
          400
        );
      }

      // Check duplicate slug belonging to another category.
      const duplicates = await sql`
        SELECT id
        FROM categories
        WHERE slug = ${newSlug}
          AND id <> ${id}
        LIMIT 1
      `;

      if (duplicates.length > 0) {
        return jsonError(
          "Another category already uses this name",
          409
        );
      }
    }

    // 9. Update category in NeonDB.
    // CASE statements distinguish omitted fields
    // from explicitly supplied null values.
    const updated = await sql`
      UPDATE categories
      SET
        name = CASE
          WHEN ${data.name !== undefined}
          THEN ${data.name ?? null}
          ELSE name
        END,

        slug = CASE
          WHEN ${data.name !== undefined}
          THEN ${newSlug}
          ELSE slug
        END,

        description = CASE
          WHEN ${data.description !== undefined}
          THEN ${data.description ?? null}
          ELSE description
        END,

        sort_order = CASE
          WHEN ${data.sortOrder !== undefined}
          THEN ${data.sortOrder ?? null}
          ELSE sort_order
        END,

        is_active = CASE
          WHEN ${data.isActive !== undefined}
          THEN ${data.isActive ?? null}
          ELSE is_active
        END

      WHERE id = ${id}

      RETURNING
        id,
        name,
        description,
        slug,
        sort_order,
        is_active,
        created_at
    `;

    if (updated.length === 0) {
      return jsonError("Category not found", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Category updated successfully",
      category: updated[0],
    });
  } catch (error) {
    console.error("Category PATCH failed:", error);

    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23505"
    ) {
      return jsonError(
        "A category with this slug already exists",
        409
      );
    }

    return jsonError(
      "Unable to update category",
      500
    );
  }
}

// ==========================================
// DELETE — REMOVE CATEGORY
// ==========================================

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // 1. Verify Super Admin authorization.
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // 2. Prevent cross-origin requests.
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin", 403);
    }

    // 3. Validate category ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError("Invalid category ID", 400);
    }

    // 4. Verify category exists.
    const existing = await sql`
      SELECT id, name
      FROM categories
      WHERE id = ${id}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return jsonError("Category not found", 404);
    }

    // 5. Delete only if no menu items reference it.
    // The database foreign key also protects against
    // concurrent inserts referencing this category.
    const deleted = await sql`
      DELETE FROM categories
      WHERE id = ${id}
        AND NOT EXISTS (
          SELECT 1
          FROM menu_items
          WHERE category_id = ${id}
        )
      RETURNING id, name
    `;

    if (deleted.length === 0) {
      return jsonError(
        "This category contains menu items. Move or remove those items before deleting the category.",
        409
      );
    }

    return NextResponse.json({
      success: true,
      message: "Category deleted successfully",
      deletedCategory: deleted[0],
    });
  } catch (error) {
    console.error("Category DELETE failed:", error);

    // PostgreSQL foreign key violation.
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23503"
    ) {
      return jsonError(
        "Category is referenced by menu items and cannot be deleted",
        409
      );
    }

    return jsonError(
      "Unable to delete category",
      500
    );
  }
}