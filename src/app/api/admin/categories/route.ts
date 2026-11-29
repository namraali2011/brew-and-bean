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
// CATEGORY VALIDATION
// ============================================

const categorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must have at least 2 characters")
      .max(100, "Category name is too long"),

    description: z
      .string()
      .trim()
      .max(1000, "Description is too long")
      .nullable()
      .optional(),

    sortOrder: z
      .number()
      .int()
      .min(0)
      .max(10000)
      .default(0),

    isActive: z.boolean().default(true),
  })
  .strict();

// ============================================
// RESPONSE HELPER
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
// SAME-ORIGIN VALIDATION
// ============================================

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

// ============================================
// GENERATE CATEGORY SLUG
// ============================================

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

// ============================================
// GET — FETCH ALL CATEGORIES
// ============================================

export async function GET() {
  try {
    // Verify Super Admin access.
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // Retrieve categories from NeonDB.
    const categories = await sql`
      SELECT
        c.id,
        c.name,
        c.description,
        c.slug,
        c.sort_order,
        c.is_active,
        c.created_at,
        (
          SELECT COUNT(*)::int
          FROM menu_items m
          WHERE m.category_id = c.id
        ) AS item_count
      FROM categories c
      ORDER BY
        c.sort_order ASC,
        c.name ASC
    `;

    return NextResponse.json(
      {
        success: true,
        count: categories.length,
        categories,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Category GET failed:", error);

    return jsonError(
      "Unable to retrieve categories",
      500
    );
  }
}

// ============================================
// POST — CREATE NEW CATEGORY
// ============================================

export async function POST(request: NextRequest) {
  try {
    // Step 1: Verify Super Admin.
    const access = await checkAdminAccess();

    if (!access.allowed) {
      return jsonError(access.message, access.status);
    }

    // Step 2: Verify request origin.
    if (!isSameOrigin(request)) {
      return jsonError("Invalid request origin", 403);
    }

    // Step 3: Check content type.
    const contentType =
      request.headers.get("content-type") || "";

    if (!contentType.includes("application/json")) {
      return jsonError(
        "Content-Type must be application/json",
        415
      );
    }

    // Step 4: Parse JSON body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON request body", 400);
    }

    // Step 5: Validate input.
    const validation = categorySchema.safeParse(body);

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

    const {
      name,
      description,
      sortOrder,
      isActive,
    } = validation.data;

    // Step 6: Generate the URL-friendly slug.
    const slug = generateSlug(name);

    if (!slug) {
      return jsonError(
        "Category name must contain valid letters or numbers",
        400
      );
    }

    // Step 7: Check for duplicate category slugs.
    const existing = await sql`
      SELECT id
      FROM categories
      WHERE slug = ${slug}
      LIMIT 1
    `;

    if (existing.length > 0) {
      return jsonError(
        "A category with this name already exists",
        409
      );
    }

    // Step 8: Save category to NeonDB.
    const inserted = await sql`
      INSERT INTO categories (
        name,
        description,
        slug,
        sort_order,
        is_active
      )
      VALUES (
        ${name},
        ${description ?? null},
        ${slug},
        ${sortOrder},
        ${isActive}
      )
      RETURNING
        id,
        name,
        description,
        slug,
        sort_order,
        is_active,
        created_at
    `;

    return NextResponse.json(
      {
        success: true,
        message: "Category created successfully",
        category: inserted[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Category POST failed:", error);

    // PostgreSQL unique constraint violation.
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
      "Unable to create category",
      500
    );
  }
}