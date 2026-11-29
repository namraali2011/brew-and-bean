import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { getCurrentUser, getStaffAccess } from "@/lib/permissions";
import { staffMembers } from "@/db/schema/cafe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Not authenticated" },
      { status: 401 }
    );
  }

  const [record] = await db
    .select({
      isActive: staffMembers.isActive,
    })
    .from(staffMembers)
    .where(eq(staffMembers.userId, user.id))
    .limit(1);

  // An inactive or improperly assigned staff member
  // must never be downgraded to a customer.
  if (record && !record.isActive) {
    return NextResponse.json(
      { error: "Staff account disabled" },
      { status: 403 }
    );
  }

  const staff = await getStaffAccess(user.id);

  if (record && !staff) {
    return NextResponse.json(
      { error: "Invalid staff assignment" },
      { status: 403 }
    );
  }

  if (!staff) {
    return NextResponse.json({
      accountType: "customer",
      destination: "/",
    });
  }

  if (staff.isSuperAdmin) {
    return NextResponse.json({
      accountType: "admin",
      destination: "/admin",
    });
  }

  if (!staff.permissions.includes("orders.view")) {
    return NextResponse.json(
      { error: "No dashboard access" },
      { status: 403 }
    );
  }

  return NextResponse.json({
    accountType: "staff",
    destination: "/staff/orders",
  });
}