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

const imageUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    try {
      const url = new URL(value);

      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "A valid HTTPS image URL is required");

const updateMenuSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),

    description: z
      .string()
      .trim()
      .max(2000)
      .nullable()
      .optional(),

    categoryId: z.string().uuid().optional(),

    price: z
      .number()
      .int()
      .positive()
      .max(100000000)
      .optional(),

    imageUrl: imageUrlSchema.nullable().optional(),

    isAvailable: z.boolean().optional(),

    isFeatured: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided"
  );

// ============================================
// JSON RESPONSE HELPER
// ============================================

function jsonError(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    { status }
  );
}

// ============================================
// SAME-ORIGIN PROTECTION
// ============================================

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (!origin) {
    return false;
  }

  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

// ============================================
// SUPER ADMIN AUTHORIZATION
// ============================================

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

// ============================================
// PATCH — UPDATE MENU ITEM
// ============================================

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // Verify authentication and role.
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // Reject cross-origin modification requests.
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin", 403);
    }

    // Validate item ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError("Invalid menu item ID", 400);
    }

    // Require JSON.
    const contentType =
      request.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      return jsonError(
        "Content-Type must be application/json",
        415
      );
    }

    // Parse request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON request body", 400);
    }

    // Validate submitted fields.
    const validation = updateMenuSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid menu item data",
          details: z.flattenError(validation.error),
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    // Check whether the menu item exists.
    const existing = await sql`
      SELECT id
      FROM menu_items
      WHERE id = ${id}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return jsonError("Menu item not found", 404);
    }

    // Validate new category when provided.
    if (data.categoryId !== undefined) {
      const categories = await sql`
        SELECT id
        FROM categories
        WHERE id = ${data.categoryId}
        LIMIT 1
      `;

      if (categories.length === 0) {
        return jsonError(
          "Selected category does not exist",
          400
        );
      }
    }

    // Update only supplied fields.
    // Existing values remain unchanged otherwise.
    const updated = await sql`
      UPDATE menu_items
      SET
        name = COALESCE(
          ${data.name ?? null},
          name
        ),

        description = CASE
          WHEN ${data.description !== undefined}
          THEN ${data.description ?? null}
          ELSE description
        END,

        category_id = COALESCE(
          ${data.categoryId ?? null}::uuid,
          category_id
        ),

        price = COALESCE(
          ${data.price ?? null},
          price
        ),

        image_url = CASE
          WHEN ${data.imageUrl !== undefined}
          THEN ${data.imageUrl ?? null}
          ELSE image_url
        END,

        is_available = COALESCE(
          ${data.isAvailable ?? null},
          is_available
        ),

        is_featured = COALESCE(
          ${data.isFeatured ?? null},
          is_featured
        ),

        updated_at = NOW()

      WHERE id = ${id}

      RETURNING
        id,
        category_id,
        name,
        description,
        price,
        image_url,
        is_available,
        is_featured,
        created_at,
        updated_at
    `;

    return NextResponse.json({
      success: true,
      message: "Menu item updated successfully",
      item: updated[0],
    });
  } catch (error) {
    console.error("Menu PATCH failed:", error);

    return jsonError(
      "Unable to update menu item",
      500
    );
  }
}

// ============================================
// DELETE — REMOVE MENU ITEM
// ============================================

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // Verify authentication and permissions.
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // Prevent cross-origin modifications.
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin", 403);
    }

    // Validate ID.
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return jsonError("Invalid menu item ID", 400);
    }

    // Check whether item exists.
    const existing = await sql`
      SELECT id, name
      FROM menu_items
      WHERE id = ${id}
      LIMIT 1
    `;

    if (existing.length === 0) {
      return jsonError("Menu item not found", 404);
    }

    // Delete only when no order references the item.
    // This preserves historical customer orders.
    const deleted = await sql`
      DELETE FROM menu_items
      WHERE id = ${id}
        AND NOT EXISTS (
          SELECT 1
          FROM order_items
          WHERE menu_item_id = ${id}
        )
      RETURNING id, name
    `;

    if (deleted.length === 0) {
      return jsonError(
        "This item is associated with customer orders. Mark it unavailable instead of deleting it.",
        409
      );
    }

    return NextResponse.json({
      success: true,
      message: "Menu item deleted successfully",
      deletedItem: deleted[0],
    });
  } catch (error) {
    console.error("Menu DELETE failed:", error);

    // PostgreSQL foreign-key violation.
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23503"
    ) {
      return jsonError(
        "This item is referenced by another record and cannot be deleted.",
        409
      );
    }

    return jsonError(
      "Unable to delete menu item",
      500
    );
  }
}