"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import Link from "next/link";

import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Coffee,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
} from "lucide-react";

import CustomerHeader from "@/components/customer/customer-header";
import CartDrawer from "@/components/cart/cart-drawer";

import {
  useCart,
  formatCartPrice,
} from "@/components/cart/cart-provider";

// ============================================
// TYPES
// ============================================

interface MenuProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string;
  featured: boolean;
  available: boolean;
}

type UnknownRecord = Record<string, unknown>;

// ============================================
// HELPERS
// ============================================

function isRecord(
  value: unknown
): value is UnknownRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getText(
  object: UnknownRecord,
  ...keys: string[]
): string {
  for (const key of keys) {
    const value = object[key];

    if (typeof value === "string") {
      return value;
    }
  }

  return "";
}

function getBoolean(
  object: UnknownRecord,
  defaultValue: boolean,
  ...keys: string[]
): boolean {
  for (const key of keys) {
    if (typeof object[key] === "boolean") {
      return object[key] as boolean;
    }
  }

  return defaultValue;
}

function getNumber(
  object: UnknownRecord,
  ...keys: string[]
): number {
  for (const key of keys) {
    const value = object[key];

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      return value;
    }

    if (
      typeof value === "string" &&
      value.trim() !== "" &&
      Number.isFinite(Number(value))
    ) {
      return Number(value);
    }
  }

  return 0;
}

function validImageUrl(
  value: string
): string | null {
  if (!value) return null;

  try {
    const parsed = new URL(value);

    return parsed.protocol === "https:"
      ? value
      : null;
  } catch {
    return null;
  }
}

// ============================================
// NORMALIZE DATABASE MENU
// ============================================

function normalizeProducts(
  payload: unknown
): MenuProduct[] {
  let rawItems: unknown[] = [];

  if (Array.isArray(payload)) {
    rawItems = payload;
  } else if (isRecord(payload)) {
    if (Array.isArray(payload.items)) {
      rawItems = payload.items;
    } else if (Array.isArray(payload.menuItems)) {
      rawItems = payload.menuItems;
    } else if (Array.isArray(payload.products)) {
      rawItems = payload.products;
    } else if (
      isRecord(payload.data) &&
      Array.isArray(payload.data.items)
    ) {
      rawItems = payload.data.items;
    }
  }

  const normalized: MenuProduct[] = [];

  for (const value of rawItems) {
    if (!isRecord(value)) continue;

    const id = getText(value, "id");
    const name = getText(value, "name");
    const price = getNumber(value, "price");

    if (
      !id ||
      !name ||
      !Number.isSafeInteger(price) ||
      price <= 0
    ) {
      continue;
    }

    const categoryObject = isRecord(value.category)
      ? value.category
      : null;

    const categoryId =
      getText(value, "categoryId", "category_id") ||
      (categoryObject
        ? getText(categoryObject, "id")
        : "");

    const categoryName =
      getText(
        value,
        "categoryName",
        "category_name"
      ) ||
      (categoryObject
        ? getText(categoryObject, "name")
        : "") ||
      "Other";

    const imageUrl = validImageUrl(
      getText(
        value,
        "imageUrl",
        "image_url",
        "image"
      )
    );

    const available = getBoolean(
      value,
      true,
      "available",
      "isAvailable",
      "is_available"
    );

    const categoryActive = categoryObject
      ? getBoolean(
          categoryObject,
          true,
          "isActive",
          "is_active"
        )
      : true;

    if (!available || !categoryActive) {
      continue;
    }

    normalized.push({
      id,
      name,
      description: getText(value, "description"),
      price,
      imageUrl,
      categoryId,
      categoryName,
      featured: getBoolean(
        value,
        false,
        "featured",
        "isFeatured",
        "is_featured"
      ),
      available,
    });
  }

  return normalized;
}

// ============================================
// PRODUCT CARD
// ============================================

function ProductCard({
  product,
}: {
  product: MenuProduct;
}) {
  const {
    addItem,
    openCart,
    getItemQuantity,
    isReady,
  } = useCart();

  const quantity = getItemQuantity(product.id);

  function handleAdd() {
    const success = addItem({
      menuItemId: product.id,
      name: product.name,
      price: product.price,
      imageUrl: product.imageUrl,
    });

    if (success) {
      openCart();
    }
  }

  return (
    <article className="group overflow-hidden rounded-[1.5rem] border border-[#e8ddcf] bg-white transition duration-300 hover:-translate-y-1 hover:shadow-xl">
      {/* Product image */}
      <div className="relative aspect-[4/3] overflow-hidden bg-[#e9ddcb]">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#e9d9c3] to-[#cba783] text-[#775139]">
            <Coffee size={48} strokeWidth={1.3} />

            <span className="text-xs font-semibold uppercase tracking-widest">
              Brew & Bean
            </span>
          </div>
        )}

        {product.featured && (
          <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-[#fff8ec] px-3 py-1.5 text-xs font-bold text-[#8a542d] shadow-sm">
            <Star size={13} fill="currentColor" />
            House Favourite
          </span>
        )}

        {quantity > 0 && (
          <span className="absolute right-4 top-4 rounded-full bg-[#321e18] px-3 py-1.5 text-xs font-bold text-white">
            {quantity} in cart
          </span>
        )}
      </div>

      {/* Product details */}
      <div className="p-5 sm:p-6">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#a66a42]">
          {product.categoryName}
        </p>

        <h3 className="text-xl font-bold tracking-tight text-[#321e18]">
          {product.name}
        </h3>

        <p className="mt-2 line-clamp-2 min-h-12 text-sm leading-6 text-[#80736b]">
          {product.description ||
            "Freshly prepared with care at Brew & Bean."}
        </p>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#f0e8de] pt-4">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-widest text-stone-400">
              Price
            </span>

            <span className="text-lg font-extrabold text-[#321e18]">
              {formatCartPrice(product.price)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleAdd}
            disabled={!isReady || quantity >= 20}
            className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#a66a42] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {quantity > 0 ? (
              <Check size={17} />
            ) : (
              <Plus size={17} />
            )}

            {quantity >= 20
              ? "Maximum Added"
              : "Add to Cart"}
          </button>
        </div>
      </div>
    </article>
  );
}

// ============================================
// HOMEPAGE
// ============================================

export default function HomePage() {
  const { openCart, itemCount } = useCart();

  const [products, setProducts] = useState<MenuProduct[]>(
    []
  );

  const [loading, setLoading] = useState(true);
  const [menuError, setMenuError] = useState("");

  const [selectedCategory, setSelectedCategory] =
    useState("all");

  const [search, setSearch] = useState("");

  // ==========================================
  // FETCH MENU
  // ==========================================

  const loadMenu = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setMenuError("");

      try {
        const response = await fetch("/api/menu", {
          method: "GET",
          cache: "no-store",
          signal,
        });

        if (!response.ok) {
          throw new Error(
            `Unable to load menu (HTTP ${response.status}).`
          );
        }

        const payload: unknown = await response.json();

        if (
          isRecord(payload) &&
          payload.success === false
        ) {
          throw new Error(
            getText(payload, "error") ||
              "Unable to retrieve the menu."
          );
        }

        const menuItems = normalizeProducts(payload);

        if (signal?.aborted) return;

        setProducts(menuItems);
      } catch (error) {
        if (signal?.aborted) return;

        setMenuError(
          error instanceof Error
            ? error.message
            : "Unable to load our café menu."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadMenu(controller.signal);

    return () => controller.abort();
  }, [loadMenu]);

  // ==========================================
  // CATEGORY FILTERS
  // ==========================================

  const categories = useMemo(() => {
    return Array.from(
      new Set(
        products.map(
          (product) => product.categoryName
        )
      )
    ).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === "all" ||
        product.categoryName === selectedCategory;

      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query) ||
        product.categoryName.toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [products, selectedCategory, search]);

  const featuredCount = products.filter(
    (product) => product.featured
  ).length;

  return (
    <div className="min-h-screen bg-[#fffaf3] text-[#321e18]">
      {/* ======================================
          NEW ACCOUNT-AWARE HEADER
      ====================================== */}
      <CustomerHeader />

      {/* ======================================
          HERO SECTION
      ====================================== */}
      <section className="relative overflow-hidden bg-[#2c1a15] text-white">
        <div className="pointer-events-none absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=2000&q=85"
            alt=""
            className="h-full w-full object-cover opacity-35"
          />

          <div className="absolute inset-0 bg-gradient-to-r from-[#24140f] via-[#291812]/90 to-[#291812]/25" />
        </div>

        <div className="relative mx-auto grid min-h-[620px] max-w-7xl items-center gap-10 px-5 py-20 lg:grid-cols-[1.15fr_0.85fr] lg:px-8">
          <div className="max-w-2xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#f4caa5]">
              <Sparkles size={14} />
              Crafted for your moments
            </div>

            <h1 className="text-[clamp(3.5rem,7vw,6.7rem)] leading-[0.99] font-black tracking-[-0.065em]">
              Good Coffee.
              <br />

              <span className="font-serif font-normal italic text-[#d5a576]">
                Better Days.
              </span>
            </h1>

            <p className="mt-8 max-w-lg text-base leading-8 text-[#e3d5c9] sm:text-lg">
              Slow down, take a sip, and savour the moment.
              From rich espresso to freshly made bites,
              there&apos;s something special waiting for you.
            </p>

            <div className="mt-10 flex flex-wrap gap-3">
              <a
                href="#menu"
                className="inline-flex items-center gap-3 rounded-xl bg-[#c68a58] px-6 py-4 text-sm font-extrabold text-[#25150f] transition hover:bg-[#e2ab78]"
              >
                Explore Our Menu
                <ArrowRight size={18} />
              </a>

              <button
                type="button"
                onClick={openCart}
                className="inline-flex items-center gap-3 rounded-xl border border-white/30 bg-white/10 px-6 py-4 text-sm font-bold text-white transition hover:bg-white/20"
              >
                <ShoppingBag size={18} />
                View Cart

                {itemCount > 0 && ` (${itemCount})`}
              </button>
            </div>

            <div className="mt-12 flex flex-wrap items-center gap-6 border-t border-white/15 pt-7 text-sm text-[#ddcbbd]">
              <span className="flex items-center gap-2">
                <Check
                  size={17}
                  className="text-[#ddb081]"
                />
                Freshly Prepared
              </span>

              <span className="flex items-center gap-2">
                <Heart
                  size={17}
                  className="text-[#ddb081]"
                />
                Made with Care
              </span>

              <span className="flex items-center gap-2">
                <Coffee
                  size={17}
                  className="text-[#ddb081]"
                />
                Your Daily Ritual
              </span>
            </div>
          </div>

          <div className="hidden items-center justify-center lg:flex">
            <div className="relative w-full max-w-sm">
              <div className="absolute -inset-5 rounded-full border border-white/15" />

              <div className="absolute -inset-10 rounded-full border border-white/10" />

              <div className="aspect-square overflow-hidden rounded-full border-[9px] border-[#e6b88b]/70 shadow-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=900&q=85"
                  alt="Fresh coffee served in a ceramic cup"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="absolute -bottom-5 -left-7 rounded-2xl border border-[#e6c59e]/30 bg-[#fff8ec] p-5 text-[#321e18] shadow-xl">
                <div className="flex gap-1 text-[#c58a51]">
                  {Array.from(
                    { length: 5 },
                    (_, index) => (
                      <Star
                        key={index}
                        size={13}
                        fill="currentColor"
                      />
                    )
                  )}
                </div>

                <p className="mt-2 text-sm font-bold">
                  Made for coffee lovers
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======================================
          BENEFITS
      ====================================== */}
      <section className="border-b border-[#e9dfd1] bg-[#f6ede2]">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-7 md:grid-cols-3 lg:px-8">
          {[
            {
              icon: Coffee,
              title: "Quality in Every Cup",
              description:
                "Coffee made with attention to detail.",
            },
            {
              icon: Heart,
              title: "Freshly Made Bites",
              description:
                "Something delicious for every craving.",
            },
            {
              icon: ShieldCheck,
              title: "Easy Online Ordering",
              description:
                "Choose your favourites in a few clicks.",
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="flex items-center gap-4"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#e7d5bf] text-[#7c5236]">
                  <Icon size={23} />
                </div>

                <div>
                  <h3 className="text-sm font-bold">
                    {item.title}
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-[#887467]">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ======================================
          MENU SECTION
      ====================================== */}
      <section
        id="menu"
        className="scroll-mt-28 py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-[#a66a42]">
                Discover Your Favourite
              </p>

              <h2 className="text-4xl font-black tracking-[-0.05em] text-[#321e18] sm:text-5xl">
                Explore Our{" "}

                <span className="font-serif font-normal italic text-[#a66a42]">
                  Menu
                </span>
              </h2>

              <p className="mt-4 max-w-xl text-sm leading-7 text-[#817166] sm:text-base">
                Coffee for your mornings, satisfying bites
                for your afternoons, and sweet treats for
                whenever you need them.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#8b6c56]">
              {featuredCount > 0 && (
                <span className="inline-flex items-center gap-2 rounded-full bg-[#f2e2d0] px-4 py-2">
                  <Star
                    size={14}
                    fill="currentColor"
                  />
                  {featuredCount} Featured
                </span>
              )}

              <span className="rounded-full bg-[#f2e2d0] px-4 py-2">
                {products.length} Menu Items
              </span>
            </div>
          </div>

          {/* CATEGORY FILTERS AND SEARCH */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedCategory("all")
                }
                aria-pressed={
                  selectedCategory === "all"
                }
                className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${
                  selectedCategory === "all"
                    ? "bg-[#321e18] text-white"
                    : "border border-[#e4d7c8] bg-white text-[#775e50] hover:bg-[#f3e8dc]"
                }`}
              >
                All Items
              </button>

              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() =>
                    setSelectedCategory(category)
                  }
                  aria-pressed={
                    selectedCategory === category
                  }
                  className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${
                    selectedCategory === category
                      ? "bg-[#321e18] text-white"
                      : "border border-[#e4d7c8] bg-white text-[#775e50] hover:bg-[#f3e8dc]"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            <label className="block w-full sm:w-64">
              <span className="sr-only">
                Search menu items
              </span>

              <input
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search the menu..."
                className="w-full rounded-xl border border-[#e3d6c8] bg-white px-4 py-3 text-sm outline-none focus:border-[#a66a42]"
              />
            </label>
          </div>

          {/* MENU PRODUCTS */}
          {loading ? (
            <div className="flex min-h-72 flex-col items-center justify-center gap-4 rounded-3xl border border-[#eadfd3] bg-white">
              <Loader2
                size={30}
                className="animate-spin text-[#a66a42]"
              />

              <p className="text-sm text-[#817166]">
                Preparing our menu...
              </p>
            </div>
          ) : menuError ? (
            <div className="rounded-3xl border border-red-200 bg-red-50 p-10 text-center">
              <h3 className="text-xl font-bold">
                We couldn't load the menu
              </h3>

              <p className="mt-3 text-sm text-red-700">
                {menuError}
              </p>

              <button
                type="button"
                onClick={() => void loadMenu()}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-6 py-3 text-sm font-bold text-white"
              >
                <RefreshCw size={17} />
                Try Again
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl border border-[#eadfd3] bg-white px-6 py-16 text-center">
              <Coffee
                size={38}
                className="mx-auto text-[#b79b84]"
              />

              <h3 className="mt-4 text-xl font-bold">
                No menu items found
              </h3>

              <p className="mt-3 text-sm text-[#817166]">
                {products.length === 0
                  ? "No available menu items have been published yet."
                  : "Try another category or search term."}
              </p>

              {products.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSelectedCategory("all");
                  }}
                  className="mt-5 rounded-xl bg-[#321e18] px-5 py-3 text-sm font-bold text-white"
                >
                  Show All Items
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                />
              ))}
            </div>
          )}

          <div className="mt-10 flex justify-center">
            <button
              type="button"
              onClick={openCart}
              className="inline-flex items-center gap-3 rounded-xl border border-[#d7bca5] px-6 py-3.5 text-sm font-bold text-[#67442d] transition hover:bg-[#f0e2d3]"
            >
              <ShoppingBag size={18} />
              View Your Cart
              <ArrowUpRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* ======================================
          ABOUT SECTION
      ====================================== */}
      <section
        id="about"
        className="scroll-mt-24 bg-[#efe3d4] py-20 sm:py-24"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 lg:grid-cols-2 lg:gap-20 lg:px-8">
          <div className="relative">
            <div className="aspect-[5/4] overflow-hidden rounded-[2rem]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=85"
                alt="Fresh coffee at a café"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="absolute -bottom-5 right-5 rounded-2xl bg-[#321e18] px-6 py-5 text-white shadow-lg">
              <Coffee
                size={27}
                className="mb-2 text-[#ddb081]"
              />

              <p className="text-sm font-bold">
                More Than Coffee
              </p>

              <p className="mt-1 text-xs text-[#d7c1ae]">
                It&apos;s a daily ritual.
              </p>
            </div>
          </div>

          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-[#a66a42]">
              The Brew & Bean Story
            </p>

            <h2 className="text-4xl leading-[1.1] font-black tracking-[-0.05em] sm:text-5xl">
              A Little Warmth
              <br />

              in Every{" "}

              <span className="font-serif font-normal italic text-[#a66a42]">
                Cup.
              </span>
            </h2>

            <p className="mt-6 text-base leading-8 text-[#776456]">
              At Brew & Bean, we believe the best moments
              happen over good coffee. Whether it&apos;s a
              quiet morning, a friendly conversation, or a
              quick break in a busy day, we&apos;re here to
              make it better.
            </p>

            <p className="mt-4 text-base leading-8 text-[#776456]">
              Our menu brings together comforting favourites,
              quality ingredients, and thoughtful preparation
              in one welcoming experience.
            </p>

            <a
              href="#menu"
              className="mt-8 inline-flex items-center gap-2 text-sm font-extrabold text-[#7c4c2e] underline decoration-[#b98b6b] underline-offset-8"
            >
              Find Your Favourite
              <ArrowRight size={17} />
            </a>
          </div>
        </div>
      </section>

      {/* ======================================
          FINAL CTA
      ====================================== */}
      <section className="bg-[#321e18] px-5 py-20 text-center text-white">
        <div className="mx-auto max-w-2xl">
          <Coffee
            size={30}
            className="mx-auto mb-5 text-[#d4a275]"
          />

          <h2 className="text-4xl font-black tracking-tight sm:text-5xl">
            Your Next Favourite
            <br />
            Is Waiting.
          </h2>

          <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-[#d9c8bb] sm:text-base">
            Pick something delicious, add it to your cart,
            and make your day a little sweeter.
          </p>

          <button
            type="button"
            onClick={openCart}
            className="mt-8 inline-flex items-center gap-3 rounded-xl bg-[#d7a270] px-7 py-4 text-sm font-extrabold text-[#321e18] transition hover:bg-[#efbf8c]"
          >
            Open My Cart
            <ArrowRight size={18} />
          </button>
        </div>
      </section>

      {/* ======================================
          FOOTER
      ====================================== */}
      <footer className="bg-[#21130f] px-5 py-12 text-white">
        <div className="mx-auto max-w-7xl lg:px-3">
          <div className="grid gap-10 border-b border-white/10 pb-10 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-3">
                <Coffee
                  size={28}
                  className="text-[#d7a270]"
                />

                <span className="text-xl font-black tracking-tight">
                  BREW & BEAN
                </span>
              </div>

              <p className="mt-4 max-w-xs text-sm leading-7 text-[#c4b4a9]">
                Quality coffee, comforting food, and moments
                worth slowing down for.
              </p>
            </div>

            <div>
              <h3 className="mb-5 text-sm font-bold">
                Quick Links
              </h3>

              <div className="flex flex-col gap-3 text-sm text-[#c4b4a9]">
                <Link href="/" className="hover:text-white">
                  Home
                </Link>

                <a href="#menu" className="hover:text-white">
                  Our Menu
                </a>

                <a href="#about" className="hover:text-white">
                  About Us
                </a>

                <Link
                  href="/orders"
                  className="hover:text-white"
                >
                  My Orders
                </Link>
              </div>
            </div>

            <div>
              <h3 className="mb-5 text-sm font-bold">
                Your Account
              </h3>

              <div className="flex flex-col gap-3 text-sm text-[#c4b4a9]">
                <Link
                  href="/login"
                  className="hover:text-white"
                >
                  Customer Login
                </Link>

                <Link
                  href="/register"
                  className="hover:text-white"
                >
                  Create Account
                </Link>

                <Link
                  href="/staff/login"
                  className="hover:text-white"
                >
                  Staff Portal
                </Link>

                <Link
                  href="/admin/login"
                  className="hover:text-white"
                >
                  Administration
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-4 pt-7 text-xs text-[#a8978a]">
            <span>
              © {new Date().getFullYear()} Brew & Bean.
              All rights reserved.
            </span>

            <span>
              Crafted with care, one cup at a time.
            </span>
          </div>
        </div>
      </footer>

      
    </div>
  );
}