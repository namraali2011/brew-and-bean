"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  X,
  Save,
  Loader2,
  ImageIcon,
  AlertTriangle,
  Star,
} from "lucide-react";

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

interface MenuManagerProps {
  items: MenuItem[];
  categories: Category[];
}

interface EditForm {
  name: string;
  description: string;
  price: string;
  categoryId: string;
  imageUrl: string;
  isAvailable: boolean;
  isFeatured: boolean;
}

function formatPrice(price: number) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
  }).format(price / 100);
}

function parsePrice(value: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    return null;
  }

  const [whole, fraction = ""] = value.trim().split(".");

  const amount =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, "0"));

  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > 100000000
  ) {
    return null;
  }

  return amount;
}

function validImageUrl(value: string): boolean {
  if (!value) return true;

  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      value.length <= 2000
    );
  } catch {
    return false;
  }
}

export default function MenuManager({
  items,
  categories,
}: MenuManagerProps) {
  const router = useRouter();

  const [editingItem, setEditingItem] =
    useState<MenuItem | null>(null);

  const [deletingItem, setDeletingItem] =
    useState<MenuItem | null>(null);

  const [form, setForm] = useState<EditForm>({
    name: "",
    description: "",
    price: "",
    categoryId: "",
    imageUrl: "",
    isAvailable: true,
    isFeatured: false,
  });

  const [loadingId, setLoadingId] =
    useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function clearMessages() {
    setError("");
    setSuccess("");
  }

  function openEditor(item: MenuItem) {
    clearMessages();

    setEditingItem(item);

    setForm({
      name: item.name,
      description: item.description ?? "",
      price: (item.price / 100).toFixed(2),
      categoryId: item.category_id,
      imageUrl: item.image_url ?? "",
      isAvailable: item.is_available,
      isFeatured: item.is_featured,
    });
  }

  function closeEditor() {
    if (loadingId) return;

    setEditingItem(null);
    clearMessages();
  }

  async function handleSave() {
    if (!editingItem || loadingId) return;

    clearMessages();

    const name = form.name.trim();
    const description = form.description.trim();
    const imageUrl = form.imageUrl.trim();
    const price = parsePrice(form.price);

    if (name.length < 2 || name.length > 150) {
      setError(
        "Product name must contain between 2 and 150 characters."
      );
      return;
    }

    if (description.length > 2000) {
      setError("Description is too long.");
      return;
    }

    if (price === null) {
      setError("Enter a valid price greater than zero.");
      return;
    }

    if (!categories.some((c) => c.id === form.categoryId)) {
      setError("Please select a valid category.");
      return;
    }

    if (!validImageUrl(imageUrl)) {
      setError("Please enter a valid HTTPS image URL.");
      return;
    }

    setLoadingId(editingItem.id);

    try {
      const response = await fetch(
        `/api/admin/menu/${editingItem.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name,
            description,
            price,
            categoryId: form.categoryId,
            imageUrl: imageUrl || null,
            isAvailable: form.isAvailable,
            isFeatured: form.isFeatured,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to update menu item."
        );
      }

      setEditingItem(null);
      setSuccess(`${name} updated successfully.`);

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setLoadingId(null);
    }
  }

  async function handleAvailability(item: MenuItem) {
    if (loadingId) return;

    clearMessages();
    setLoadingId(item.id);

    try {
      const response = await fetch(
        `/api/admin/menu/${item.id}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            isAvailable: !item.is_available,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to update availability."
        );
      }

      setSuccess(
        `${item.name} is now ${
          item.is_available ? "unavailable" : "available"
        }.`
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to change availability."
      );
    } finally {
      setLoadingId(null);
    }
  }

  async function handleDelete() {
    if (!deletingItem || loadingId) return;

    const item = deletingItem;

    clearMessages();
    setLoadingId(item.id);

    try {
      const response = await fetch(
        `/api/admin/menu/${item.id}`,
        {
          method: "DELETE",
          credentials: "same-origin",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to delete this item."
        );
      }

      setDeletingItem(null);
      setSuccess(`${item.name} deleted successfully.`);

      router.refresh();
    } catch (err) {
      setDeletingItem(null);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete menu item."
      );
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Feedback Messages */}
      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-700"
        >
          {success}
        </div>
      )}

      {error && !editingItem && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Menu Items */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center">
          <ImageIcon
            size={45}
            className="mx-auto mb-4 text-stone-300"
          />

          <h3 className="text-lg font-bold text-[#321e18]">
            No menu items yet
          </h3>

          <p className="mt-2 text-sm text-stone-500">
            Add your first product using the form above.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:shadow-md"
            >
              {/* Product Image */}
              <div className="relative h-48 bg-[#f8f4ed]">
                {item.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.image_url}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <ImageIcon
                      size={45}
                      className="text-stone-300"
                    />
                  </div>
                )}

                {item.is_featured && (
                  <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                    <Star size={13} />
                    Featured
                  </span>
                )}
              </div>

              {/* Details */}
              <div className="p-5">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a66a42]">
                  {item.category_name}
                </p>

                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-bold text-[#321e18]">
                    {item.name}
                  </h3>

                  <span className="shrink-0 font-bold text-[#a66a42]">
                    {formatPrice(item.price)}
                  </span>
                </div>

                <p className="mt-3 line-clamp-2 min-h-10 text-sm leading-6 text-stone-500">
                  {item.description || "No description"}
                </p>

                <div className="mt-4">
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                      item.is_available
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {item.is_available
                      ? "Available"
                      : "Unavailable"}
                  </span>
                </div>

                {/* Controls */}
                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-stone-100 pt-4">
                  <button
                    type="button"
                    disabled={loadingId !== null}
                    onClick={() => openEditor(item)}
                    className="flex items-center justify-center gap-1 rounded-lg bg-[#f8f4ed] px-2 py-3 text-xs font-semibold text-[#321e18] hover:bg-[#e7dac9] disabled:opacity-50"
                  >
                    <Pencil size={15} />
                    Edit
                  </button>

                  <button
                    type="button"
                    disabled={loadingId !== null}
                    onClick={() => handleAvailability(item)}
                    className="flex items-center justify-center gap-1 rounded-lg bg-blue-50 px-2 py-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                  >
                    {loadingId === item.id ? (
                      <Loader2
                        size={15}
                        className="animate-spin"
                      />
                    ) : item.is_available ? (
                      <EyeOff size={15} />
                    ) : (
                      <Eye size={15} />
                    )}

                    {item.is_available ? "Hide" : "Show"}
                  </button>

                  <button
                    type="button"
                    disabled={loadingId !== null}
                    onClick={() => {
                      clearMessages();
                      setDeletingItem(item);
                    }}
                    className="flex items-center justify-center gap-1 rounded-lg bg-red-50 px-2 py-3 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <Trash2 size={15} />
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-menu-title"
            className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl md:p-8"
          >
            <div className="mb-6 flex items-center justify-between">
              <h2
                id="edit-menu-title"
                className="text-2xl font-bold text-[#321e18]"
              >
                Edit Menu Item
              </h2>

              <button
                type="button"
                onClick={closeEditor}
                disabled={loadingId !== null}
                aria-label="Close editor"
                className="rounded-lg p-2 hover:bg-stone-100 disabled:opacity-50"
              >
                <X size={22} />
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleSave();
              }}
              className="max-h-[70vh] space-y-4 overflow-y-auto pr-1"
            >
              {/* Name */}
              <div>
                <label
                  htmlFor="edit-name"
                  className="mb-2 block text-sm font-semibold"
                >
                  Product Name
                </label>

                <input
                  id="edit-name"
                  required
                  minLength={2}
                  maxLength={150}
                  value={form.name}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      name: event.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-stone-300 p-3 outline-none focus:border-[#a66a42]"
                />
              </div>

              {/* Category */}
              <div>
                <label
                  htmlFor="edit-category"
                  className="mb-2 block text-sm font-semibold"
                >
                  Category
                </label>

                <select
                  id="edit-category"
                  required
                  value={form.categoryId}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      categoryId: event.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-stone-300 bg-white p-3"
                >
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

              {/* Price */}
              <div>
                <label
                  htmlFor="edit-price"
                  className="mb-2 block text-sm font-semibold"
                >
                  Price (PKR)
                </label>

                <input
                  id="edit-price"
                  type="number"
                  required
                  min="0.01"
                  max="1000000"
                  step="0.01"
                  value={form.price}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      price: event.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              {/* Image */}
              <div>
                <label
                  htmlFor="edit-image"
                  className="mb-2 block text-sm font-semibold"
                >
                  Image URL
                </label>

                <input
                  id="edit-image"
                  type="url"
                  value={form.imageUrl}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      imageUrl: event.target.value,
                    })
                  }
                  placeholder="https://..."
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="edit-description"
                  className="mb-2 block text-sm font-semibold"
                >
                  Description
                </label>

                <textarea
                  id="edit-description"
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      description: event.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              {/* Checkboxes */}
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isAvailable}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        isAvailable: event.target.checked,
                      })
                    }
                    className="accent-[#321e18]"
                  />
                  Available
                </label>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        isFeatured: event.target.checked,
                      })
                    }
                    className="accent-[#321e18]"
                  />
                  Featured
                </label>
              </div>

              {/* Save */}
              <button
                type="submit"
                disabled={loadingId !== null}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] py-3 font-bold text-white hover:bg-[#503428] disabled:opacity-50"
              >
                {loadingId ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={18} />
                )}

                {loadingId ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-menu-title"
            className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl"
          >
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
              <AlertTriangle
                size={28}
                className="text-red-600"
              />
            </div>

            <h2
              id="delete-menu-title"
              className="text-2xl font-bold text-[#321e18]"
            >
              Delete Menu Item?
            </h2>

            <p className="mt-3 text-sm leading-6 text-stone-600">
              Are you sure you want to delete{" "}
              <strong>{deletingItem.name}</strong>?
              This action cannot be undone.
            </p>

            <p className="mt-3 text-xs text-stone-500">
              Items associated with customer orders cannot
              be permanently deleted.
            </p>

            <div className="mt-7 flex gap-3">
              <button
                type="button"
                disabled={loadingId !== null}
                onClick={() => setDeletingItem(null)}
                className="flex-1 rounded-xl border border-stone-300 py-3 font-semibold text-stone-700 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={loadingId !== null}
                onClick={handleDelete}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {loadingId ? (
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