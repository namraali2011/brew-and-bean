"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  X,
  Save,
  Loader2,
  FolderOpen,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

interface Category {
  id: string;
  name: string;
  description: string | null;
  slug: string;
  sort_order: number;
  is_active: boolean;
  item_count: number;
  created_at: string;
}

interface CategoryForm {
  name: string;
  description: string;
  sortOrder: string;
  isActive: boolean;
}

interface ApiResponse {
  success: boolean;
  error?: string;
  message?: string;
  categories?: Category[];
  category?: Category;
}

const emptyForm: CategoryForm = {
  name: "",
  description: "",
  sortOrder: "0",
  isActive: true,
};

// ============================================
// COMPONENT
// ============================================

export default function CategoryManager() {
  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingCategory, setEditingCategory] =
    useState<Category | null>(null);

  const [deletingCategory, setDeletingCategory] =
    useState<Category | null>(null);

  const [form, setForm] = useState<CategoryForm>(emptyForm);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ============================================
  // HELPERS
  // ============================================

  function clearMessages() {
    setError("");
    setSuccess("");
  }

  function getErrorMessage(error: unknown): string {
    return error instanceof Error
      ? error.message
      : "An unexpected error occurred.";
  }

  async function readResponse(
    response: Response
  ): Promise<ApiResponse> {
    const data: ApiResponse = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.error || "The request could not be completed."
      );
    }

    return data;
  }

  // ============================================
  // FETCH CATEGORIES
  // ============================================

  const fetchCategories = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch(
        "/api/admin/categories",
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const data = await readResponse(response);

      setCategories(data.categories ?? []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  // ============================================
  // FORM VALIDATION
  // ============================================

  function validateForm(): {
    name: string;
    description: string | null;
    sortOrder: number;
    isActive: boolean;
  } | null {
    const name = form.name.trim();
    const description = form.description.trim();
    const sortOrder = Number(form.sortOrder);

    if (name.length < 2 || name.length > 100) {
      setError(
        "Category name must contain 2–100 characters."
      );
      return null;
    }

    if (description.length > 1000) {
      setError(
        "Description must not exceed 1000 characters."
      );
      return null;
    }

    if (
      !Number.isInteger(sortOrder) ||
      sortOrder < 0 ||
      sortOrder > 10000
    ) {
      setError(
        "Display order must be a number between 0 and 10000."
      );
      return null;
    }

    return {
      name,
      description: description || null,
      sortOrder,
      isActive: form.isActive,
    };
  }

  // ============================================
  // CREATE CATEGORY
  // ============================================

  async function handleCreate(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    clearMessages();

    const payload = validateForm();

    if (!payload) return;

    setSaving(true);

    try {
      const response = await fetch(
        "/api/admin/categories",
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      await readResponse(response);

      setSuccess(
        `Category "${payload.name}" created successfully.`
      );

      setForm(emptyForm);

      await fetchCategories();

      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ============================================
  // OPEN EDITOR
  // ============================================

  function openEditor(category: Category) {
    clearMessages();

    setEditingCategory(category);

    setForm({
      name: category.name,
      description: category.description ?? "",
      sortOrder: String(category.sort_order),
      isActive: category.is_active,
    });
  }

  function closeEditor() {
    if (saving) return;

    setEditingCategory(null);
    setForm(emptyForm);
    clearMessages();
  }

  // ============================================
  // UPDATE CATEGORY
  // ============================================

  async function handleUpdate(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!editingCategory || saving) return;

    clearMessages();

    const payload = validateForm();

    if (!payload) return;

    setSaving(true);

    try {
      const response = await fetch(
        `/api/admin/categories/${editingCategory.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      await readResponse(response);

      setEditingCategory(null);
      setForm(emptyForm);

      setSuccess(
        `Category "${payload.name}" updated successfully.`
      );

      await fetchCategories();

      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ============================================
  // TOGGLE AVAILABILITY
  // ============================================

  async function handleToggle(category: Category) {
    if (saving) return;

    clearMessages();
    setSaving(true);

    try {
      const response = await fetch(
        `/api/admin/categories/${category.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            isActive: !category.is_active,
          }),
        }
      );

      await readResponse(response);

      setSuccess(
        `${category.name} is now ${
          category.is_active ? "inactive" : "active"
        }.`
      );

      await fetchCategories();

      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ============================================
  // DELETE CATEGORY
  // ============================================

  async function handleDelete() {
    if (!deletingCategory || saving) return;

    const category = deletingCategory;

    clearMessages();
    setSaving(true);

    try {
      const response = await fetch(
        `/api/admin/categories/${category.id}`,
        {
          method: "DELETE",
          credentials: "same-origin",
        }
      );

      await readResponse(response);

      setDeletingCategory(null);

      setSuccess(
        `Category "${category.name}" deleted successfully.`
      );

      await fetchCategories();

      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err));
      setDeletingCategory(null);
    } finally {
      setSaving(false);
    }
  }

  // ============================================
  // STATISTICS
  // ============================================

  const activeCount = categories.filter(
    (category) => category.is_active
  ).length;

  const totalItems = categories.reduce(
    (total, category) =>
      total + Number(category.item_count),
    0
  );

  // ============================================
  // UI
  // ============================================

  return (
    <div className="space-y-8">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-[#a66a42]">
            Café Administration
          </p>

          <h2 className="text-2xl font-bold text-[#321e18]">
            Category Management
          </h2>

          <p className="mt-2 text-sm text-stone-500">
            Organise your café menu into categories.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            clearMessages();
            void fetchCategories();
          }}
          disabled={loading || saving}
          className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw
            size={18}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* FEEDBACK */}
      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          <CheckCircle2 size={20} />
          {success}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* STATISTICS */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">
            Total Categories
          </p>
          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {categories.length}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">
            Active Categories
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {activeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <p className="text-sm text-stone-500">
            Assigned Menu Items
          </p>
          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {totalItems}
          </p>
        </div>
      </div>

      {/* CREATE CATEGORY */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
            <Plus size={22} />
          </div>

          <div>
            <h3 className="text-xl font-bold text-[#321e18]">
              Add New Category
            </h3>
            <p className="text-sm text-stone-500">
              Create a new category for your menu.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreate}
          className="grid gap-5 md:grid-cols-2"
        >
          <div>
            <label
              htmlFor="category-name"
              className="mb-2 block text-sm font-semibold"
            >
              Category Name *
            </label>

            <input
              id="category-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={
                editingCategory ? "" : form.name
              }
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  name: event.target.value,
                }))
              }
              disabled={saving || !!editingCategory}
              placeholder="e.g. Cold Coffee"
              className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-[#a66a42] disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="category-order"
              className="mb-2 block text-sm font-semibold"
            >
              Display Order
            </label>

            <input
              id="category-order"
              type="number"
              min={0}
              max={10000}
              value={
                editingCategory ? "0" : form.sortOrder
              }
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  sortOrder: event.target.value,
                }))
              }
              disabled={saving || !!editingCategory}
              className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-[#a66a42] disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="category-description"
              className="mb-2 block text-sm font-semibold"
            >
              Description
            </label>

            <textarea
              id="category-description"
              rows={3}
              maxLength={1000}
              value={
                editingCategory ? "" : form.description
              }
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  description: event.target.value,
                }))
              }
              disabled={saving || !!editingCategory}
              placeholder="Describe this category..."
              className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-[#a66a42] disabled:opacity-50"
            />
          </div>

          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={
                  editingCategory ? true : form.isActive
                }
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    isActive: event.target.checked,
                  }))
                }
                disabled={saving || !!editingCategory}
                className="h-4 w-4 accent-[#321e18]"
              />
              Active Category
            </label>

            <button
              type="submit"
              disabled={saving || !!editingCategory}
              className="flex items-center gap-2 rounded-xl bg-[#321e18] px-6 py-3 font-semibold text-white hover:bg-[#503428] disabled:opacity-50"
            >
              {saving ? (
                <Loader2
                  size={18}
                  className="animate-spin"
                />
              ) : (
                <Plus size={18} />
              )}

              Add Category
            </button>
          </div>
        </form>
      </section>

      {/* CATEGORY LIST */}
      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="border-b border-stone-100 p-6">
          <h3 className="text-xl font-bold text-[#321e18]">
            Existing Categories
          </h3>

          <p className="mt-2 text-sm text-stone-500">
            Categories currently stored in NeonDB.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12">
            <Loader2
              size={24}
              className="animate-spin text-[#a66a42]"
            />
            <span className="text-sm text-stone-500">
              Loading categories...
            </span>
          </div>
        ) : categories.length === 0 ? (
          <div className="p-14 text-center">
            <FolderOpen
              size={42}
              className="mx-auto mb-4 text-stone-300"
            />
            <h4 className="font-bold text-[#321e18]">
              No Categories Found
            </h4>
            <p className="mt-2 text-sm text-stone-500">
              Create your first category above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {categories.map((category) => (
              <div
                key={category.id}
                className="flex flex-col gap-4 p-5 transition hover:bg-stone-50 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex items-start gap-4">
                  <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
                    <FolderOpen size={23} />
                  </div>

                  <div>
                    <h4 className="font-bold text-[#321e18]">
                      {category.name}
                    </h4>

                    <p className="mt-1 max-w-xl text-sm text-stone-500">
                      {category.description ||
                        "No description provided."}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600">
                        {category.item_count} items
                      </span>

                      <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600">
                        Order: {category.sort_order}
                      </span>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          category.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {category.is_active
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 lg:shrink-0">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => openEditor(category)}
                    className="flex items-center gap-2 rounded-lg bg-[#f8f4ed] px-4 py-2.5 text-sm font-semibold text-[#321e18] hover:bg-[#e7dac9] disabled:opacity-50"
                  >
                    <Pencil size={16} />
                    Edit
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void handleToggle(category)
                    }
                    className="flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                  >
                    {category.is_active ? (
                      <EyeOff size={16} />
                    ) : (
                      <Eye size={16} />
                    )}

                    {category.is_active
                      ? "Deactivate"
                      : "Activate"}
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      clearMessages();
                      setDeletingCategory(category);
                    }}
                    className="flex items-center gap-2 rounded-lg bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* EDIT MODAL */}
      {editingCategory && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-category-title"
            className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-6 flex items-center justify-between">
              <h3
                id="edit-category-title"
                className="text-2xl font-bold text-[#321e18]"
              >
                Edit Category
              </h3>

              <button
                type="button"
                disabled={saving}
                onClick={closeEditor}
                aria-label="Close editor"
                className="rounded-lg p-2 hover:bg-stone-100 disabled:opacity-50"
              >
                <X size={22} />
              </button>
            </div>

            <form
              onSubmit={handleUpdate}
              className="space-y-5"
            >
              <div>
                <label
                  htmlFor="edit-category-name"
                  className="mb-2 block text-sm font-semibold"
                >
                  Category Name
                </label>

                <input
                  id="edit-category-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={form.name}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-category-order"
                  className="mb-2 block text-sm font-semibold"
                >
                  Display Order
                </label>

                <input
                  id="edit-category-order"
                  type="number"
                  min={0}
                  max={10000}
                  value={form.sortOrder}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      sortOrder: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-category-description"
                  className="mb-2 block text-sm font-semibold"
                >
                  Description
                </label>

                <textarea
                  id="edit-category-description"
                  rows={3}
                  maxLength={1000}
                  value={form.description}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      isActive: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#321e18]"
                />
                Active Category
              </label>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] py-3 font-semibold text-white hover:bg-[#503428] disabled:opacity-50"
              >
                {saving ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={18} />
                )}

                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION */}
      {deletingCategory && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-category-title"
            className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl"
          >
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
              <AlertTriangle
                size={28}
                className="text-red-600"
              />
            </div>

            <h3
              id="delete-category-title"
              className="text-2xl font-bold text-[#321e18]"
            >
              Delete Category?
            </h3>

            <p className="mt-3 text-sm leading-6 text-stone-600">
              Are you sure you want to delete{" "}
              <strong>{deletingCategory.name}</strong>?
            </p>

            {Number(deletingCategory.item_count) > 0 && (
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                This category contains menu items.
                Move or delete those items before removing
                the category. You can deactivate it instead.
              </p>
            )}

            <div className="mt-7 flex gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeletingCategory(null)}
                className="flex-1 rounded-xl border border-stone-300 py-3 font-semibold"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  saving ||
                  Number(deletingCategory.item_count) > 0
                }
                onClick={() => void handleDelete()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Trash2 size={18} />
                )}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}