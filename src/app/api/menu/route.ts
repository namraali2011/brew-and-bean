import { NextResponse } from "next/server";

import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================
// TYPES
// ============================================

interface MenuItemRow {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category_id: string;
  category_name: string;
  category_slug: string;
  is_available: boolean;
  is_featured: boolean;
}

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}

// ============================================
// RESPONSE HELPERS
// ============================================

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

// ============================================
// GET — PUBLIC CAFE MENU
// ============================================

export async function GET() {
  try {
    // ----------------------------------------
    // 1. FETCH ACTIVE CATEGORIES
    // ----------------------------------------

    const categoryRows = await sql`
      SELECT
        id,
        name,
        slug,
        description,
        sort_order

      FROM categories

      WHERE is_active = true

      ORDER BY
        sort_order ASC,
        name ASC
    `;

    // ----------------------------------------
    // 2. FETCH AVAILABLE MENU ITEMS
    // ----------------------------------------

    const menuRows = await sql`
      SELECT
        m.id,
        m.name,
        m.description,
        m.price,
        m.image_url,
        m.category_id,
        m.is_available,
        m.is_featured,

        c.name AS category_name,
        c.slug AS category_slug

      FROM menu_items m

      INNER JOIN categories c
        ON c.id = m.category_id

      WHERE m.is_available = true
        AND c.is_active = true
        AND m.price > 0

      ORDER BY
        c.sort_order ASC,
        m.is_featured DESC,
        m.name ASC
    `;

    // ----------------------------------------
    // 3. NORMALISE CATEGORY DATA
    // ----------------------------------------

    const categories = (
      categoryRows as unknown as CategoryRow[]
    ).map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      sortOrder: category.sort_order,
    }));

    // ----------------------------------------
    // 4. NORMALISE MENU ITEM DATA
    // ----------------------------------------

    // Prices are returned in paisa to match
    // our cart provider and order API.
    //
    // Example:
    // 45000 paisa = PKR 450.

    const items = (
      menuRows as unknown as MenuItemRow[]
    ).map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description ?? "",
      price: Number(item.price),

      imageUrl: item.image_url,

      categoryId: item.category_id,
      categoryName: item.category_name,
      categorySlug: item.category_slug,

      featured: item.is_featured,
      available: item.is_available,
    }));

    // ----------------------------------------
    // 5. CALCULATE PUBLIC MENU STATISTICS
    // ----------------------------------------

    const featuredCount = items.filter(
      (item) => item.featured
    ).length;

    // ----------------------------------------
    // 6. RETURN PUBLIC MENU
    // ----------------------------------------

    return NextResponse.json(
      {
        success: true,

        items,
        categories,

        statistics: {
          totalItems: items.length,
          totalCategories: categories.length,
          featuredItems: featuredCount,
        },

        currency: "PKR",
        priceUnit: "paisa",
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
      "Public menu API failed:",
      error
    );

    return errorResponse(
      "Unable to load the café menu.",
      500
    );
  }
}