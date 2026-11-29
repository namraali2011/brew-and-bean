import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";

// ============================================
// PERMISSION DEFINITIONS
// ============================================

export const STAFF_PERMISSIONS = {
  VIEW_ORDERS: "orders.view",
  CONFIRM_ORDERS: "orders.confirm",
  COMPLETE_ORDERS: "orders.complete",
  CANCEL_ORDERS: "orders.cancel",
} as const;

export type StaffPermission =
  (typeof STAFF_PERMISSIONS)[keyof typeof STAFF_PERMISSIONS];

// ============================================
// TYPES
// ============================================

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}

export interface StaffAccess {
  userId: string;
  staffId: string;
  roleId: string;
  roleName: string;
  isSystemRole: boolean;
  isActive: boolean;
  isSuperAdmin: boolean;
  permissions: string[];
}

interface StaffRow {
  staff_id: string;
  user_id: string;
  role_id: string;
  role_name: string;
  is_system_role: boolean;
  is_active: boolean;
  permissions: string[] | null;
}

// ============================================
// GET CURRENT BETTER AUTH USER
// ============================================

export async function getCurrentUser(): Promise<
  CurrentUser | null
> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return null;
  }

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    emailVerified: session.user.emailVerified,
  };
}

// ============================================
// GET STAFF ACCESS FROM NEONDB
// ============================================

export async function getStaffAccess(
  userId: string
): Promise<StaffAccess | null> {
  if (!userId || typeof userId !== "string") {
    return null;
  }

  const rows = await sql`
    SELECT
      sm.id AS staff_id,
      sm.user_id,
      sm.role_id,
      sm.is_active,

      sr.name AS role_name,
      sr.is_system_role,

      COALESCE(
        (
          SELECT json_agg(
            rp.permission
            ORDER BY rp.permission
          )
          FROM role_permissions rp
          WHERE rp.role_id = sr.id
        ),
        '[]'::json
      ) AS permissions

    FROM staff_members sm

    INNER JOIN staff_roles sr
      ON sr.id = sm.role_id

    WHERE sm.user_id = ${userId}

    LIMIT 1
  `;

  if (rows.length === 0) {
    return null;
  }

  const row = rows[0] as unknown as StaffRow;

  const isActive = row.is_active === true;

  const isSystemRole = row.is_system_role === true;

  const roleName = row.role_name;

  const isSuperAdmin =
    isActive &&
    isSystemRole &&
    roleName === "super_admin";

  // Keep inactive staff records visible to
  // account-classification logic, but remove
  // their effective permissions.
  //
  // This prevents inactive staff from
  // automatically being classified as customers.

  const permissions = isActive
    ? Array.isArray(row.permissions)
      ? row.permissions.filter(
          (permission): permission is string =>
            typeof permission === "string"
        )
      : []
    : [];

  return {
    userId: row.user_id,
    staffId: row.staff_id,
    roleId: row.role_id,
    roleName,
    isSystemRole,
    isActive,
    isSuperAdmin,
    permissions,
  };
}

// ============================================
// CHECK INDIVIDUAL PERMISSIONS
// ============================================

export function hasPermission(
  access: StaffAccess | null | undefined,
  permission: string
): boolean {
  if (!access || !access.isActive) {
    return false;
  }

  // Super Admin has full administrative access.
  if (access.isSuperAdmin) {
    return true;
  }

  // Custom roles receive only their
  // explicitly assigned permissions.
  return access.permissions.includes(permission);
}

// ============================================
// GET COMPLETE CURRENT ACCESS
// ============================================

export async function getCurrentAccess() {
  const user = await getCurrentUser();

  if (!user) {
    return {
      user: null,
      staff: null,
      accountType: "guest" as const,
    };
  }

  const staff = await getStaffAccess(user.id);

  if (!staff) {
    return {
      user,
      staff: null,
      accountType: "customer" as const,
    };
  }

  if (!staff.isActive) {
    return {
      user,
      staff,
      accountType: "inactive_staff" as const,
    };
  }

  if (staff.isSuperAdmin) {
    return {
      user,
      staff,
      accountType: "admin" as const,
    };
  }

  return {
    user,
    staff,
    accountType: "staff" as const,
  };
}

// ============================================
// REQUIRE SUPER ADMIN
// ============================================

export async function requireSuperAdmin() {
  const access = await getCurrentAccess();

  if (!access.user) {
    redirect("/admin/login");
  }

  if (
    access.accountType !== "admin" ||
    !access.staff?.isSuperAdmin
  ) {
    redirect("/403");
  }

  return {
    user: access.user,
    staff: access.staff,
  };
}

// ============================================
// REQUIRE ACTIVE STAFF
// ============================================

export async function requireStaff() {
  const access = await getCurrentAccess();

  if (!access.user) {
    redirect("/staff/login");
  }

  // Super Admin accounts use their own dashboard.
  // Customer and inactive staff accounts are denied.
  if (
    access.accountType !== "staff" ||
    !access.staff ||
    !access.staff.isActive ||
    !hasPermission(
      access.staff,
      STAFF_PERMISSIONS.VIEW_ORDERS
    )
  ) {
    redirect("/403");
  }

  return {
    user: access.user,
    staff: access.staff,
  };
}

// ============================================
// REQUIRE CUSTOMER
// ============================================

export async function requireCustomer() {
  const access = await getCurrentAccess();

  if (!access.user) {
    redirect("/login");
  }

  // Customer-only pages must never allow
  // staff or administrator identities.
  if (access.accountType !== "customer") {
    redirect("/403");
  }

  return access.user;
}

// ============================================
// REQUIRE SPECIFIC STAFF PERMISSION
// ============================================

export async function requireStaffPermission(
  permission: StaffPermission
) {
  const access = await requireStaff();

  if (!hasPermission(access.staff, permission)) {
    redirect("/403");
  }

  return access;
}

// ============================================
// API AUTHORIZATION HELPERS
// ============================================
//
// Unlike page authorization, an API should
// return HTTP 401 or 403 instead of redirecting.
//
// API handlers can use the following functions
// to check permissions and return JSON errors
// as appropriate.
// ============================================

export async function canManageAdmin(): Promise<boolean> {
  const access = await getCurrentAccess();

  return (
    access.accountType === "admin" &&
    access.staff?.isSuperAdmin === true
  );
}

export async function canManageOrders(
  permission: StaffPermission
): Promise<boolean> {
  const access = await getCurrentAccess();

  if (!access.staff || !access.staff.isActive) {
    return false;
  }

  if (access.accountType === "admin") {
    return true;
  }

  if (access.accountType !== "staff") {
    return false;
  }

  return (
    hasPermission(
      access.staff,
      STAFF_PERMISSIONS.VIEW_ORDERS
    ) &&
    hasPermission(access.staff, permission)
  );
}

// ============================================
// OPTIONAL ACCOUNT CLASSIFICATION
// ============================================

export async function getAccountDestination(): Promise<{
  accountType:
    | "guest"
    | "customer"
    | "admin"
    | "staff"
    | "inactive_staff";
  destination: string;
}> {
  const access = await getCurrentAccess();

  switch (access.accountType) {
    case "admin":
      return {
        accountType: "admin",
        destination: "/admin",
      };

    case "staff":
      return {
        accountType: "staff",
        destination: "/staff/orders",
      };

    case "customer":
      return {
        accountType: "customer",
        destination: "/",
      };

    case "inactive_staff":
      return {
        accountType: "inactive_staff",
        destination: "/403",
      };

    default:
      return {
        accountType: "guest",
        destination: "/login",
      };
  }
}