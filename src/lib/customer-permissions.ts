
import "server-only";

import { redirect } from "next/navigation";

import { sql } from "@/lib/db";
import { getCurrentAccess } from "@/lib/permissions";

// ============================================
// CUSTOMER ROLE DEFINITIONS
// ============================================

export const CUSTOMER_ROLES = {
  REGULAR: "regular_customer",
  LOYALTY: "loyalty_member",
} as const;

export type CustomerRole =
  (typeof CUSTOMER_ROLES)[keyof typeof CUSTOMER_ROLES];

// ============================================
// CUSTOMER PERMISSION DEFINITIONS
// ============================================

export const CUSTOMER_PERMISSIONS = {
  CREATE_ORDERS: "customer.orders.create",
  VIEW_ORDERS: "customer.orders.view",
  CANCEL_ORDERS: "customer.orders.cancel",

  CREATE_RESERVATIONS: "customer.reservations.create",
  VIEW_RESERVATIONS: "customer.reservations.view",
  CANCEL_RESERVATIONS: "customer.reservations.cancel",

  VIEW_LOYALTY: "customer.loyalty.view",
  EARN_POINTS: "customer.loyalty.earn",
  REDEEM_POINTS: "customer.loyalty.redeem",
  VIEW_LOYALTY_HISTORY: "customer.loyalty.history",
} as const;

export type CustomerPermission =
  (typeof CUSTOMER_PERMISSIONS)[keyof typeof CUSTOMER_PERMISSIONS];

// ============================================
// TYPES
// ============================================

export interface CustomerProfile {
  userId: string;
  roleId: string;
  roleName: CustomerRole;
  displayName: string;
  isLoyaltyMember: boolean;

  loyaltyPoints: number;
  lifetimePointsEarned: number;
  lifetimePointsRedeemed: number;

  loyaltyJoinedAt: string | null;

  permissions: CustomerPermission[];

  createdAt: string;
  updatedAt: string;
}

export interface LoyaltySettings {
  isEnabled: boolean;
  spendingThreshold: number;
  pointsPerThreshold: number;
  redemptionValue: number;
  minimumRedemptionPoints: number;
  maximumDiscountPercent: number;
}

interface CustomerProfileRow {
  user_id: string;
  role_id: string;
  role_name: CustomerRole;
  display_name: string;

  loyalty_points: number | string;
  lifetime_points_earned: number | string;
  lifetime_points_redeemed: number | string;

  loyalty_joined_at: string | null;

  permissions: string[] | null;

  created_at: string;
  updated_at: string;
}

// ============================================
// SAFE NUMBER CONVERSION
// ============================================

function toSafeNumber(value: unknown): number {
  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < 0
  ) {
    throw new Error(
      "Invalid customer loyalty value."
    );
  }

  return number;
}

// ============================================
// CREATE DEFAULT CUSTOMER PROFILE
// ============================================

export async function ensureCustomerProfile(
  userId: string
): Promise<void> {
  if (!userId || typeof userId !== "string") {
    return;
  }

  // Only users without staff membership
  // can receive a customer profile.
  //
  // Existing loyalty memberships are preserved.

  await sql`
    INSERT INTO customer_profiles (
      user_id,
      role_id
    )

    SELECT
      u.id,
      r.id

    FROM "user" u

    CROSS JOIN customer_roles r

    WHERE u.id = ${userId}

      AND r.name = 'regular_customer'

      AND NOT EXISTS (
        SELECT 1
        FROM staff_members sm
        WHERE sm.user_id = u.id
      )

    ON CONFLICT (user_id) DO NOTHING
  `;
}

// ============================================
// GET CUSTOMER PROFILE
// ============================================

export async function getCustomerProfile(
  userId: string
): Promise<CustomerProfile | null> {
  if (!userId || typeof userId !== "string") {
    return null;
  }

  await ensureCustomerProfile(userId);

  const rows = await sql`
    SELECT
      cp.user_id,
      cp.role_id,

      r.name AS role_name,
      r.display_name,

      cp.loyalty_points,
      cp.lifetime_points_earned,
      cp.lifetime_points_redeemed,
      cp.loyalty_joined_at,

      cp.created_at,
      cp.updated_at,

      COALESCE(
        (
          SELECT json_agg(
            rp.permission
            ORDER BY rp.permission
          )

          FROM customer_role_permissions rp

          WHERE rp.role_id = r.id
        ),
        '[]'::json
      ) AS permissions

    FROM customer_profiles cp

    INNER JOIN customer_roles r
      ON r.id = cp.role_id

    WHERE cp.user_id = ${userId}

      AND r.name IN (
        'regular_customer',
        'loyalty_member'
      )

      AND NOT EXISTS (
        SELECT 1
        FROM staff_members sm
        WHERE sm.user_id = cp.user_id
      )

    LIMIT 1
  `;

  if (rows.length === 0) {
    return null;
  }

  const row =
    rows[0] as unknown as CustomerProfileRow;

  const knownPermissions = new Set<string>(
    Object.values(CUSTOMER_PERMISSIONS)
  );

  const permissions: CustomerPermission[] =
    Array.isArray(row.permissions)
      ? row.permissions.filter(
          (
            permission
          ): permission is CustomerPermission =>
            typeof permission === "string" &&
            knownPermissions.has(permission)
        )
      : [];

  return {
    userId: row.user_id,
    roleId: row.role_id,
    roleName: row.role_name,
    displayName: row.display_name,

    isLoyaltyMember:
      row.role_name === CUSTOMER_ROLES.LOYALTY,

    loyaltyPoints:
      toSafeNumber(row.loyalty_points),

    lifetimePointsEarned:
      toSafeNumber(row.lifetime_points_earned),

    lifetimePointsRedeemed:
      toSafeNumber(row.lifetime_points_redeemed),

    loyaltyJoinedAt: row.loyalty_joined_at,

    permissions,

    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ============================================
// GET LOYALTY PROGRAMME SETTINGS
// ============================================

export async function getLoyaltySettings():
  Promise<LoyaltySettings> {
  const rows = await sql`
    SELECT
      is_enabled,
      spending_threshold,
      points_per_threshold,
      redemption_value,
      minimum_redemption_points,
      maximum_discount_percent

    FROM loyalty_settings

    WHERE id = 1

    LIMIT 1
  `;

  if (rows.length === 0) {
    throw new Error(
      "Loyalty programme settings are missing."
    );
  }

  const row = rows[0];

  return {
    isEnabled: row.is_enabled === true,

    spendingThreshold:
      toSafeNumber(row.spending_threshold),

    pointsPerThreshold:
      toSafeNumber(row.points_per_threshold),

    redemptionValue:
      toSafeNumber(row.redemption_value),

    minimumRedemptionPoints:
      toSafeNumber(row.minimum_redemption_points),

    maximumDiscountPercent:
      toSafeNumber(row.maximum_discount_percent),
  };
}

// ============================================
// CHECK CUSTOMER PERMISSION
// ============================================

export function hasCustomerPermission(
  profile: CustomerProfile | null | undefined,
  permission: CustomerPermission
): boolean {
  if (!profile) {
    return false;
  }

  // Regular customers cannot receive
  // loyalty privileges.

  if (
    permission.startsWith("customer.loyalty.") &&
    !profile.isLoyaltyMember
  ) {
    return false;
  }

  return profile.permissions.includes(permission);
}

// ============================================
// GET CURRENT CUSTOMER ACCESS
// ============================================

export async function getCurrentCustomerAccess() {
  const access = await getCurrentAccess();

  if (!access.user) {
    return {
      user: null,
      profile: null,
      accountType: access.accountType,
      isCustomer: false,
      isLoyaltyMember: false,
    };
  }

  if (access.accountType !== "customer") {
    return {
      user: access.user,
      profile: null,
      accountType: access.accountType,
      isCustomer: false,
      isLoyaltyMember: false,
    };
  }

  const profile = await getCustomerProfile(
    access.user.id
  );

  return {
    user: access.user,
    profile,
    accountType: "customer" as const,

    isCustomer: profile !== null,

    isLoyaltyMember:
      profile?.isLoyaltyMember === true,
  };
}

// ============================================
// REQUIRE CUSTOMER PROFILE
// ============================================

export async function requireCustomerProfile() {
  const access = await getCurrentCustomerAccess();

  if (!access.user) {
    redirect("/login");
  }

  if (!access.isCustomer || !access.profile) {
    redirect("/403");
  }

  return {
    user: access.user,
    profile: access.profile,
  };
}

// ============================================
// REQUIRE CUSTOMER PERMISSION
// ============================================

export async function requireCustomerPermission(
  permission: CustomerPermission
) {
  const access = await requireCustomerProfile();

  if (
    !hasCustomerPermission(
      access.profile,
      permission
    )
  ) {
    redirect("/403");
  }

  return access;
}

// ============================================
// REQUIRE LOYALTY MEMBERSHIP
// ============================================

export async function requireLoyaltyMember() {
  const access = await requireCustomerPermission(
    CUSTOMER_PERMISSIONS.VIEW_LOYALTY
  );

  if (!access.profile.isLoyaltyMember) {
    redirect("/403");
  }

  return access;
}

// ============================================
// API AUTHORIZATION HELPERS
// ============================================

export async function canUseCustomerPermission(
  permission: CustomerPermission
): Promise<boolean> {
  const access = await getCurrentCustomerAccess();

  if (!access.isCustomer || !access.profile) {
    return false;
  }

  return hasCustomerPermission(
    access.profile,
    permission
  );
}

// ============================================
// CHECK LOYALTY EARNING ELIGIBILITY
// ============================================

export async function canEarnLoyaltyPoints():
  Promise<boolean> {
  const access = await getCurrentCustomerAccess();

  if (
    !access.isCustomer ||
    !access.profile ||
    !hasCustomerPermission(
      access.profile,
      CUSTOMER_PERMISSIONS.EARN_POINTS
    )
  ) {
    return false;
  }

  const settings = await getLoyaltySettings();

  return settings.isEnabled;
}

// ============================================
// CHECK LOYALTY REDEMPTION ELIGIBILITY
// ============================================

export async function canRedeemLoyaltyPoints():
  Promise<boolean> {
  const access = await getCurrentCustomerAccess();

  if (
    !access.isCustomer ||
    !access.profile ||
    !hasCustomerPermission(
      access.profile,
      CUSTOMER_PERMISSIONS.REDEEM_POINTS
    )
  ) {
    return false;
  }

  const settings = await getLoyaltySettings();

  return (
    settings.isEnabled &&
    settings.maximumDiscountPercent > 0 &&
    access.profile.loyaltyPoints >=
      settings.minimumRedemptionPoints
  );
}
