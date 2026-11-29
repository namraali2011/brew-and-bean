import Link from "next/link";
import { revalidatePath } from "next/cache";
import {
  ArrowLeft,
  Coffee,
  Plus,
  Package,
  CheckCircle2,
  XCircle,
  FolderOpen,
} from "lucide-react";

import { sql } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/permissions";
import MenuManager from "@/components/admin/menu-manager";
import CategoryManager from "@/components/admin/category-manager";

export const dynamic = "force-dynamic";

interface Category {
  id: string;
  name: string;
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category_id: string;
  category_name: string;
  is_available: boolean;
  is_featured: boolean;
}

// ============================================
// SERVER ACTION — ADD MENU ITEM
// ============================================

async function addMenuItem(formData: FormData) {
  "use server";

  // Only the Super Admin can add menu items.
  await requireSuperAdmin();

  const name = String(formData.get("name") ?? "").trim();

  const description = String(
    formData.get("description") ?? ""
  ).trim();

  const categoryId = String(
    formData.get("categoryId") ?? ""
  ).trim();

  const priceInput = String(
    formData.get("price") ?? ""
  ).trim();

  const imageUrl = String(
    formData.get("imageUrl") ?? ""
  ).trim();

  const isAvailable =
    formData.get("isAvailable") === "on";

  const isFeatured =
    formData.get("isFeatured") === "on";

  // Validate product name.
  if (name.length < 2 || name.length > 150) {
    throw new Error(
      "Product name must contain 2 to 150 characters."
    );
  }

  // Validate product description.
  if (description.length > 2000) {
    throw new Error(
      "Description cannot exceed 2000 characters."
    );
  }

  // Validate category ID.
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(categoryId)) {
    throw new Error("Invalid category ID.");
  }

  // Convert PKR amount into paisa.
  // Example: 450.50 PKR = 45050 paisa.
  if (!/^\d+(\.\d{1,2})?$/.test(priceInput)) {
    throw new Error("Enter a valid price.");
  }

  const [whole, fraction = ""] = priceInput.split(".");

  const price =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, "0"));

  if (
    !Number.isSafeInteger(price) ||
    price <= 0 ||
    price > 100000000
  ) {
    throw new Error("Price is outside the allowed range.");
  }

  // Validate optional image URL.
  if (imageUrl) {
    if (imageUrl.length > 2000) {
      throw new Error("Image URL is too long.");
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(imageUrl);
    } catch {
      throw new Error("Invalid image URL.");
    }

    if (
      parsedUrl.protocol !== "https:" ||
      parsedUrl.username ||
      parsedUrl.password
    ) {
      throw new Error(
        "Product image must use a valid HTTPS URL."
      );
    }
  }

  // Check that the category exists and is active.
  const categoryRows = await sql`
    SELECT id
    FROM categories
    WHERE id = ${categoryId}
      AND is_active = true
    LIMIT 1
  `;

  if (categoryRows.length === 0) {
    throw new Error(
      "Selected category does not exist or is inactive."
    );
  }

  // Insert the product into NeonDB.
  await sql`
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
      ${description || null},
      ${price},
      ${imageUrl || null},
      ${isAvailable},
      ${isFeatured}
    )
  `;

  // Refresh database-backed pages.
  revalidatePath("/admin/menu");
  revalidatePath("/admin");
  revalidatePath("/");
}

// ============================================
// MENU MANAGEMENT PAGE
// ============================================

export default async function AdminMenuPage() {
  // Secure page on the server.
  await requireSuperAdmin();

  // Fetch categories and menu items from NeonDB.
  const [categoryRows, menuRows] = await Promise.all([
    sql`
      SELECT
        id,
        name
      FROM categories
      WHERE is_active = true
      ORDER BY sort_order ASC, name ASC
    `,

    sql`
      SELECT
        m.id,
        m.name,
        m.description,
        m.price,
        m.image_url,
        m.category_id,
        c.name AS category_name,
        m.is_available,
        m.is_featured
      FROM menu_items m
      INNER JOIN categories c
        ON c.id = m.category_id
      ORDER BY
        c.sort_order ASC,
        m.name ASC
    `,
  ]);

  const categories = categoryRows as unknown as Category[];

  const menuItems = menuRows as unknown as MenuItem[];

  const availableCount = menuItems.filter(
    (item) => item.is_available
  ).length;

  const unavailableCount =
    menuItems.length - availableCount;

  return (
    <div className="space-y-10">
      {/* PAGE HEADER */}
      <header>
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#a66a42] hover:underline"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
              Café Administration
            </p>

            <h1 className="text-3xl font-extrabold text-[#321e18] md:text-4xl">
              Menu Management
            </h1>

            <p className="mt-3 text-sm text-stone-500">
              Manage café products, categories, prices,
              descriptions, images and availability.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-semibold text-white">
            <Coffee size={19} />
            Brew & Bean
          </div>
        </div>
      </header>

      {/* STATISTICS */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <Package
            size={25}
            className="mb-4 text-[#a66a42]"
          />

          <p className="text-sm text-stone-500">
            Total Menu Items
          </p>

          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {menuItems.length}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <CheckCircle2
            size={25}
            className="mb-4 text-emerald-600"
          />

          <p className="text-sm text-stone-500">
            Available Items
          </p>

          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {availableCount}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <XCircle
            size={25}
            className="mb-4 text-red-500"
          />

          <p className="text-sm text-stone-500">
            Unavailable Items
          </p>

          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {unavailableCount}
          </p>
        </div>
      </section>

      {/* ADD MENU ITEM */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
            <Plus size={23} />
          </div>

          <div>
            <h2 className="text-xl font-bold text-[#321e18]">
              Add New Menu Item
            </h2>

            <p className="mt-1 text-sm text-stone-500">
              Add a new product to your café menu.
            </p>
          </div>
        </div>

        {categories.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
            <p className="font-bold">
              No active categories found.
            </p>

            <p className="mt-2">
              Create or activate a category using the
              Category Management section below.
            </p>
          </div>
        ) : (
          <form
            action={addMenuItem}
            className="grid gap-5 md:grid-cols-2"
          >
            {/* PRODUCT NAME */}
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Product Name *
              </label>

              <input
                id="name"
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={150}
                placeholder="e.g. Caramel Latte"
                className="w-full rounded-xl border border-stone-300 px-4 py-3 text-stone-900 outline-none focus:border-[#a66a42]"
              />
            </div>

            {/* CATEGORY */}
            <div>
              <label
                htmlFor="categoryId"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Category *
              </label>

              <select
                id="categoryId"
                name="categoryId"
                required
                defaultValue=""
                className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-stone-900 outline-none focus:border-[#a66a42]"
              >
                <option value="" disabled>
                  Select a category
                </option>

                {categories.map((category) => (
                  <option
                    key={category.id}
                    value={category.id}
                  >
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            {/* PRICE */}
            <div>
              <label
                htmlFor="price"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Price (PKR) *
              </label>

              <input
                id="price"
                name="price"
                type="number"
                required
                min="0.01"
                max="1000000"
                step="0.01"
                placeholder="450"
                className="w-full rounded-xl border border-stone-300 px-4 py-3 text-stone-900 outline-none focus:border-[#a66a42]"
              />
            </div>

            {/* IMAGE URL */}
            <div>
              <label
                htmlFor="imageUrl"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Product Image URL
              </label>

              <input
                id="imageUrl"
                name="imageUrl"
                type="url"
                maxLength={2000}
                placeholder="https://images.pexels.com/..."
                className="w-full rounded-xl border border-stone-300 px-4 py-3 text-stone-900 outline-none focus:border-[#a66a42]"
              />
            </div>

            {/* DESCRIPTION */}
            <div className="md:col-span-2">
              <label
                htmlFor="description"
                className="mb-2 block text-sm font-semibold text-stone-700"
              >
                Product Description
              </label>

              <textarea
                id="description"
                name="description"
                rows={3}
                maxLength={2000}
                placeholder="Describe your product..."
                className="w-full rounded-xl border border-stone-300 px-4 py-3 text-stone-900 outline-none focus:border-[#a66a42]"
              />
            </div>

            {/* AVAILABILITY */}
            <label className="flex items-center gap-3 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                name="isAvailable"
                defaultChecked
                className="h-4 w-4 accent-[#321e18]"
              />

              Available for customers
            </label>

            {/* FEATURED */}
            <label className="flex items-center gap-3 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                name="isFeatured"
                className="h-4 w-4 accent-[#321e18]"
              />

              Featured product
            </label>

            {/* SUBMIT */}
            <div className="md:col-span-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#503428]"
              >
                <Plus size={19} />
                Add Menu Item
              </button>
            </div>
          </form>
        )}
      </section>

      {/* INTERACTIVE PRODUCT MANAGER */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#321e18]">
              All Menu Items
            </h2>

            <p className="mt-2 text-sm text-stone-500">
              Edit, delete, hide or show your existing
              products.
            </p>
          </div>

          <span className="rounded-full bg-[#f8f4ed] px-4 py-2 text-sm font-semibold text-[#321e18]">
            {menuItems.length} Products
          </span>
        </div>

        <MenuManager
          items={menuItems}
          categories={categories}
        />
      </section>

      {/* CATEGORY MANAGEMENT */}
      <section
        id="category-management"
        className="scroll-mt-28 border-t border-stone-200 pt-8"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-[#e7dac9] p-3 text-[#321e18]">
            <FolderOpen size={24} />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-[#321e18]">
              Manage Menu Categories
            </h2>

            <p className="mt-1 text-sm text-stone-500">
              Create, organise, edit and deactivate café
              categories.
            </p>
          </div>
        </div>

        <CategoryManager />
      </section>
    </div>
  );
}