"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

// ============================================
// CONFIGURATION
// ============================================

const CART_STORAGE_KEY = "brew-and-bean-cart-v1";

const MAX_CART_ITEMS = 30;
const MAX_ITEM_QUANTITY = 20;

// ============================================
// TYPES
// ============================================

// Menu prices are stored in paisa.
// Example: PKR 450 = 45000.

export interface CartItem {
  menuItemId: string;
  name: string;
  price: number;
  imageUrl: string | null;
  quantity: number;
}

export interface AddToCartItem {
  menuItemId: string;
  name: string;
  price: number;
  imageUrl?: string | null;
}

interface CartContextValue {
  items: CartItem[];

  isReady: boolean;

  itemCount: number;
  uniqueItemCount: number;
  subtotal: number;

  isCartOpen: boolean;

  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;

  addItem: (
    item: AddToCartItem,
    quantity?: number
  ) => boolean;

  removeItem: (menuItemId: string) => void;

  updateQuantity: (
    menuItemId: string,
    quantity: number
  ) => void;

  increaseQuantity: (menuItemId: string) => void;
  decreaseQuantity: (menuItemId: string) => void;

  clearCart: () => void;

  getItemQuantity: (menuItemId: string) => number;

  getCheckoutItems: () => {
    menuItemId: string;
    quantity: number;
  }[];
}

interface CartProviderProps {
  children: ReactNode;
}

// ============================================
// CONTEXT
// ============================================

const CartContext = createContext<CartContextValue | null>(
  null
);

// ============================================
// VALIDATION HELPERS
// ============================================

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isValidPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= 100000000
  );
}

function isValidQuantity(
  value: unknown
): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_ITEM_QUANTITY
  );
}

function sanitizeCartItem(
  value: unknown
): CartItem | null {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return null;
  }

  const item = value as Record<string, unknown>;

  if (
    typeof item.menuItemId !== "string" ||
    !isValidUuid(item.menuItemId)
  ) {
    return null;
  }

  if (
    typeof item.name !== "string" ||
    item.name.trim().length < 1 ||
    item.name.length > 150
  ) {
    return null;
  }

  if (!isValidPrice(item.price)) {
    return null;
  }

  if (!isValidQuantity(item.quantity)) {
    return null;
  }

  let imageUrl: string | null = null;

  if (typeof item.imageUrl === "string") {
    try {
      const parsedUrl = new URL(item.imageUrl);

      if (
        parsedUrl.protocol === "https:" &&
        !parsedUrl.username &&
        !parsedUrl.password &&
        item.imageUrl.length <= 2000
      ) {
        imageUrl = item.imageUrl;
      }
    } catch {
      imageUrl = null;
    }
  }

  return {
    menuItemId: item.menuItemId,
    name: item.name.trim(),
    price: item.price,
    imageUrl,
    quantity: item.quantity,
  };
}

// ============================================
// READ SAVED CART
// ============================================

function readStoredCart(): CartItem[] {
  try {
    const stored = window.localStorage.getItem(
      CART_STORAGE_KEY
    );

    if (!stored) {
      return [];
    }

    const parsed: unknown = JSON.parse(stored);

    if (!Array.isArray(parsed)) {
      return [];
    }

    const validItems: CartItem[] = [];
    const existingIds = new Set<string>();

    for (const value of parsed) {
      const item = sanitizeCartItem(value);

      if (!item) {
        continue;
      }

      if (existingIds.has(item.menuItemId)) {
        continue;
      }

      existingIds.add(item.menuItemId);
      validItems.push(item);

      if (validItems.length >= MAX_CART_ITEMS) {
        break;
      }
    }

    return validItems;
  } catch {
    // Invalid browser storage must not break
    // the shopping experience.
    return [];
  }
}

// ============================================
// PROVIDER
// ============================================

export function CartProvider({
  children,
}: CartProviderProps) {
  const [items, setItems] = useState<CartItem[]>([]);

  const [isReady, setIsReady] = useState(false);

  const [isCartOpen, setIsCartOpen] = useState(false);

  // ------------------------------------------
  // RESTORE CART AFTER HYDRATION
  // ------------------------------------------

  useEffect(() => {
    setItems(readStoredCart());
    setIsReady(true);
  }, []);

  // ------------------------------------------
  // SAVE CART WHEN IT CHANGES
  // ------------------------------------------

  useEffect(() => {
    if (!isReady) {
      return;
    }

    try {
      window.localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify(items)
      );
    } catch {
      // Storage may be disabled or full.
      // Cart will still work in memory.
    }
  }, [items, isReady]);

  // ------------------------------------------
  // CART DISPLAY CONTROLS
  // ------------------------------------------

  const openCart = useCallback(() => {
    setIsCartOpen(true);
  }, []);

  const closeCart = useCallback(() => {
    setIsCartOpen(false);
  }, []);

  const toggleCart = useCallback(() => {
    setIsCartOpen((previous) => !previous);
  }, []);

  // ------------------------------------------
  // ADD PRODUCT
  // ------------------------------------------

  const addItem = useCallback(
    (
      product: AddToCartItem,
      quantity = 1
    ): boolean => {
      if (!isReady) {
        return false;
      }

      if (
        !isValidUuid(product.menuItemId) ||
        typeof product.name !== "string" ||
        product.name.trim().length < 1 ||
        product.name.length > 150 ||
        !isValidPrice(product.price) ||
        !isValidQuantity(quantity)
      ) {
        return false;
      }

      const existing = items.find(
        (item) =>
          item.menuItemId === product.menuItemId
      );

      if (
        existing &&
        existing.quantity + quantity >
          MAX_ITEM_QUANTITY
      ) {
        return false;
      }

      if (
        !existing &&
        items.length >= MAX_CART_ITEMS
      ) {
        return false;
      }

      let imageUrl: string | null = null;

      if (typeof product.imageUrl === "string") {
        try {
          const url = new URL(product.imageUrl);

          if (
            url.protocol === "https:" &&
            !url.username &&
            !url.password &&
            product.imageUrl.length <= 2000
          ) {
            imageUrl = product.imageUrl;
          }
        } catch {
          imageUrl = null;
        }
      }

      setItems((previous) => {
        const found = previous.find(
          (item) =>
            item.menuItemId === product.menuItemId
        );

        if (found) {
          if (
            found.quantity + quantity >
            MAX_ITEM_QUANTITY
          ) {
            return previous;
          }

          return previous.map((item) =>
            item.menuItemId === product.menuItemId
              ? {
                  ...item,
                  quantity: item.quantity + quantity,
                }
              : item
          );
        }

        if (previous.length >= MAX_CART_ITEMS) {
          return previous;
        }

        return [
          ...previous,
          {
            menuItemId: product.menuItemId,
            name: product.name.trim(),
            price: product.price,
            imageUrl,
            quantity,
          },
        ];
      });

      return true;
    },
    [items, isReady]
  );

  // ------------------------------------------
  // REMOVE PRODUCT
  // ------------------------------------------

  const removeItem = useCallback(
    (menuItemId: string) => {
      setItems((previous) =>
        previous.filter(
          (item) =>
            item.menuItemId !== menuItemId
        )
      );
    },
    []
  );

  // ------------------------------------------
  // UPDATE QUANTITY
  // ------------------------------------------

  const updateQuantity = useCallback(
    (menuItemId: string, quantity: number) => {
      if (
        !Number.isInteger(quantity) ||
        quantity > MAX_ITEM_QUANTITY
      ) {
        return;
      }

      if (quantity <= 0) {
        setItems((previous) =>
          previous.filter(
            (item) =>
              item.menuItemId !== menuItemId
          )
        );

        return;
      }

      setItems((previous) =>
        previous.map((item) =>
          item.menuItemId === menuItemId
            ? {
                ...item,
                quantity,
              }
            : item
        )
      );
    },
    []
  );

  // ------------------------------------------
  // INCREASE QUANTITY
  // ------------------------------------------

  const increaseQuantity = useCallback(
    (menuItemId: string) => {
      setItems((previous) =>
        previous.map((item) => {
          if (item.menuItemId !== menuItemId) {
            return item;
          }

          if (item.quantity >= MAX_ITEM_QUANTITY) {
            return item;
          }

          return {
            ...item,
            quantity: item.quantity + 1,
          };
        })
      );
    },
    []
  );

  // ------------------------------------------
  // DECREASE QUANTITY
  // ------------------------------------------

  const decreaseQuantity = useCallback(
    (menuItemId: string) => {
      setItems((previous) =>
        previous
          .map((item) => {
            if (item.menuItemId !== menuItemId) {
              return item;
            }

            return {
              ...item,
              quantity: item.quantity - 1,
            };
          })
          .filter((item) => item.quantity > 0)
      );
    },
    []
  );

  // ------------------------------------------
  // CLEAR CART
  // ------------------------------------------

  const clearCart = useCallback(() => {
    setItems([]);
    setIsCartOpen(false);
  }, []);

  // ------------------------------------------
  // GET PRODUCT QUANTITY
  // ------------------------------------------

  const getItemQuantity = useCallback(
    (menuItemId: string): number => {
      return (
        items.find(
          (item) =>
            item.menuItemId === menuItemId
        )?.quantity ?? 0
      );
    },
    [items]
  );

  // ------------------------------------------
  // BUILD SECURE CHECKOUT PAYLOAD
  // ------------------------------------------

  // The checkout API receives ONLY:
  // menuItemId and quantity.
  //
  // Never submit browser-stored prices,
  // subtotals or discounts.

  const getCheckoutItems = useCallback(() => {
    return items.map((item) => ({
      menuItemId: item.menuItemId,
      quantity: item.quantity,
    }));
  }, [items]);

  // ------------------------------------------
  // CALCULATE DISPLAY TOTALS
  // ------------------------------------------

  const itemCount = useMemo(
    () =>
      items.reduce(
        (total, item) => total + item.quantity,
        0
      ),
    [items]
  );

  const uniqueItemCount = items.length;

  const subtotal = useMemo(
    () =>
      items.reduce(
        (total, item) =>
          total + item.price * item.quantity,
        0
      ),
    [items]
  );

  // ------------------------------------------
  // PROVIDER VALUE
  // ------------------------------------------

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      isReady,
      itemCount,
      uniqueItemCount,
      subtotal,
      isCartOpen,

      openCart,
      closeCart,
      toggleCart,

      addItem,
      removeItem,
      updateQuantity,
      increaseQuantity,
      decreaseQuantity,
      clearCart,

      getItemQuantity,
      getCheckoutItems,
    }),
    [
      items,
      isReady,
      itemCount,
      uniqueItemCount,
      subtotal,
      isCartOpen,
      openCart,
      closeCart,
      toggleCart,
      addItem,
      removeItem,
      updateQuantity,
      increaseQuantity,
      decreaseQuantity,
      clearCart,
      getItemQuantity,
      getCheckoutItems,
    ]
  );

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

// ============================================
// CUSTOM HOOK
// ============================================

export function useCart(): CartContextValue {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error(
      "useCart must be used inside CartProvider."
    );
  }

  return context;
}

// ============================================
// PRICE FORMATTER
// ============================================

export function formatCartPrice(
  amountInPaisa: number
): string {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 2,
  }).format(amountInPaisa / 100);
}