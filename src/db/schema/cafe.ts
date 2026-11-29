import {
  pgTable,
  pgEnum,
  uuid,
  text,
  varchar,
  integer,
  boolean,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

// ==========================================
// 1. ENUMS
// ==========================================

export const orderStatusEnum = pgEnum("order_status", [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
]);

export const rewardTypeEnum = pgEnum("reward_type", [
  "percentage_discount",
  "fixed_discount",
  "free_item",
]);

export const loyaltyTierEnum = pgEnum("loyalty_tier", [
  "new",
  "returning",
  "regular",
  "vip",
]);

// ==========================================
// 2. MENU CATEGORIES
// ==========================================

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),

  name: varchar("name", { length: 100 }).notNull(),

  description: text("description"),

  slug: varchar("slug", { length: 120 }).notNull().unique(),

  sortOrder: integer("sort_order").default(0).notNull(),

  isActive: boolean("is_active").default(true).notNull(),

  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).defaultNow().notNull(),
});

// ==========================================
// 3. MENU ITEMS
// ==========================================

export const menuItems = pgTable("menu_items", {
  id: uuid("id").defaultRandom().primaryKey(),

  categoryId: uuid("category_id")
    .references(() => categories.id)
    .notNull(),

  name: varchar("name", { length: 150 }).notNull(),

  description: text("description"),

  // Prices stored in the smallest currency unit
  price: integer("price").notNull(),

  imageUrl: text("image_url"),

  isAvailable: boolean("is_available")
    .default(true)
    .notNull(),

  isFeatured: boolean("is_featured")
    .default(false)
    .notNull(),

  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).defaultNow().notNull(),

  updatedAt: timestamp("updated_at", {
    withTimezone: true,
  }).defaultNow().notNull(),
}, (table) => [
  index("menu_category_idx").on(table.categoryId),
]);

// ==========================================
// 4. STAFF ROLES
// ==========================================

export const staffRoles = pgTable("staff_roles", {
  id: uuid("id").defaultRandom().primaryKey(),

  name: varchar("name", { length: 100 })
    .notNull()
    .unique(),

  description: text("description"),

  isSystemRole: boolean("is_system_role")
    .default(false)
    .notNull(),

  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).defaultNow().notNull(),
});

// ==========================================
// 5. ROLE PERMISSIONS
// ==========================================

export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    roleId: uuid("role_id")
      .references(() => staffRoles.id, {
        onDelete: "cascade",
      })
      .notNull(),

    permission: varchar("permission", {
      length: 100,
    }).notNull(),
  },
  (table) => [
    uniqueIndex("role_permission_unique").on(
      table.roleId,
      table.permission
    ),
  ]
);

// ==========================================
// 6. STAFF MEMBERS
// ==========================================

export const staffMembers = pgTable("staff_members", {
  id: uuid("id").defaultRandom().primaryKey(),

  // Better Auth user ID
  userId: text("user_id").notNull().unique(),

  roleId: uuid("role_id")
    .references(() => staffRoles.id, {
      onDelete: "restrict",
    })
    .notNull(),

  isActive: boolean("is_active")
    .default(true)
    .notNull(),

  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).defaultNow().notNull(),
});

// ==========================================
// 7. ORDERS
// ==========================================

export const orders = pgTable("orders", {
  id: uuid("id").defaultRandom().primaryKey(),

  // Better Auth customer ID
  userId: text("user_id").notNull(),

  status: orderStatusEnum("status")
    .default("pending")
    .notNull(),

  subtotal: integer("subtotal").notNull(),

  discountAmount: integer("discount_amount")
    .default(0)
    .notNull(),

  total: integer("total").notNull(),

  customerNotes: text("customer_notes"),

  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).defaultNow().notNull(),

  updatedAt: timestamp("updated_at", {
    withTimezone: true,
  }).defaultNow().notNull(),
}, (table) => [
  index("orders_customer_idx").on(table.userId),
  index("orders_status_idx").on(table.status),
]);

// ==========================================
// 8. ORDER ITEMS
// ==========================================

export const orderItems = pgTable("order_items", {
  id: uuid("id").defaultRandom().primaryKey(),

  orderId: uuid("order_id")
    .references(() => orders.id, {
      onDelete: "cascade",
    })
    .notNull(),

  menuItemId: uuid("menu_item_id")
    .references(() => menuItems.id, {
      onDelete: "restrict",
    })
    .notNull(),

  // Historical item details
  itemName: varchar("item_name", {
    length: 150,
  }).notNull(),

  quantity: integer("quantity").notNull(),

  unitPrice: integer("unit_price").notNull(),

  lineTotal: integer("line_total").notNull(),

  isComplimentary: boolean("is_complimentary")
    .default(false)
    .notNull(),
}, (table) => [
  index("order_items_order_idx").on(table.orderId),
]);

// ==========================================
// 9. ORDER STATUS HISTORY
// ==========================================

export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    orderId: uuid("order_id")
      .references(() => orders.id, {
        onDelete: "cascade",
      })
      .notNull(),

    changedBy: text("changed_by").notNull(),

    previousStatus: orderStatusEnum("previous_status"),

    newStatus: orderStatusEnum("new_status").notNull(),

    // Mandatory in application logic for cancellations
    reason: text("reason"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    }).defaultNow().notNull(),
  },
  (table) => [
    index("order_history_order_idx").on(table.orderId),
  ]
);

// ==========================================
// 10. LOYALTY REWARDS
// ==========================================

export const loyaltyRewards = pgTable("loyalty_rewards", {
  id: uuid("id").defaultRandom().primaryKey(),

  name: varchar("name", { length: 150 }).notNull(),

  description: text("description"),

  targetTier: loyaltyTierEnum("target_tier").notNull(),

  rewardType: rewardTypeEnum("reward_type").notNull(),

  // Percentage or fixed discount amount
  rewardValue: integer("reward_value").default(0).notNull(),

  // Used for complimentary menu items
  freeMenuItemId: uuid("free_menu_item_id")
    .references(() => menuItems.id, {
      onDelete: "restrict",
    }),

  minCompletedOrders: integer("min_completed_orders")
    .default(0)
    .notNull(),

  isActive: boolean("is_active")
    .default(true)
    .notNull(),

  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).defaultNow().notNull(),
});

// ==========================================
// 11. CUSTOMER REWARD REDEMPTIONS
// ==========================================

export const rewardRedemptions = pgTable(
  "reward_redemptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    userId: text("user_id").notNull(),

    rewardId: uuid("reward_id")
      .references(() => loyaltyRewards.id)
      .notNull(),

    orderId: uuid("order_id")
      .references(() => orders.id)
      .notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    }).defaultNow().notNull(),
  },
  (table) => [
    index("redemptions_customer_idx").on(table.userId),
  ]
);