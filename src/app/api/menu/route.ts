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
// VALIDATION SCHEMA
// ============================================

const menuItemSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain at least 2 characters")
    .max(150),

  description: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .nullable(),

  categoryId: z.string().uuid(),

  // Price in smallest currency unit (paisa).
  // Example: PKR 450.00 = 45000.
  price: z.number().int().positive().max(100000000),

  imageUrl: z
    .string()
    .trim()
    .url()
    .refine(
      (value) => {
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
      },
      "Image URL must use HTTPS"
    )
    .optional()
    .nullable(),

  isAvailable: z.boolean().default(true),

  isFeatured: z.boolean().default(false),
});

// ============================================
// SERVER-SIDE ADMIN AUTHORIZATION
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
// GET — FETCH ALL MENU ITEMS
// ============================================

export async function GET() {
  try {
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: access.message,
        },
        { status: access.status }
      );
    }

    const items = await sql`
      SELECT
        m.id,
        m.name,
        m.description,
        m.price,
        m.image_url,
        m.is_available,
        m.is_featured,
        m.category_id,
        c.name AS category_name,
        m.created_at,
        m.updated_at
      FROM menu_items m
      INNER JOIN categories c
        ON c.id = m.category_id
      ORDER BY
        c.sort_order ASC,
        m.name ASC
    `;

    return NextResponse.json(
      {
        success: true,
        count: items.length,
        items,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Menu GET failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve menu items",
      },
      { status: 500 }
    );
  }
}

// ============================================
// POST — ADD NEW MENU ITEM
// ============================================

export async function POST(request: NextRequest) {
  try {
    // Step 1: Verify authenticated Super Admin
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: access.message,
        },
        { status: access.status }
      );
    }

    // Step 2: Validate request content type
    const contentType =
      request.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      return NextResponse.json(
        {
          success: false,
          error: "Content-Type must be application/json",
        },
        { status: 415 }
      );
    }

    // Step 3: Parse JSON
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid JSON request body",
        },
        { status: 400 }
      );
    }

    // Step 4: Validate menu item fields
    const validation = menuItemSchema.safeParse(body);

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

    const {
      name,
      description,
      categoryId,
      price,
      imageUrl,
      isAvailable,
      isFeatured,
    } = validation.data;

    // Step 5: Verify category exists
    const categories = await sql`
      SELECT id
      FROM categories
      WHERE id = ${categoryId}
      LIMIT 1
    `;

    if (categories.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Selected category does not exist",
        },
        { status: 400 }
      );
    }

    // Step 6: Insert new menu item into NeonDB
    const inserted = await sql`
      INSERT INTO menu_items (
        category_id,
        name,
        description,
        price,
        image_url,
        is_available,
        is_featured
      )
      VALUES (
        ${categoryId},
        ${name},
        ${description ?? null},
        ${price},
        ${imageUrl ?? null},
        ${isAvailable},
        ${isFeatured}
      )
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

    return NextResponse.json(
      {
        success: true,
        message: "Menu item created successfully",
        item: inserted[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Menu POST failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to create menu item",
      },
      { status: 500 }
    );
  }
}