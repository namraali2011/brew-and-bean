import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: ".env.local" });

async function main() {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL ||
    process.env.ALLOW_LOCAL_ADMIN_BOOTSTRAP !== "true"
  ) {
    throw new Error(
      "Admin bootstrap is restricted to local development."
    );
  }

  const databaseUrl = process.env.DATABASE_URL;
  const adminEmail = process.env.SUPER_ADMIN_EMAIL
    ?.trim()
    .toLowerCase();

  if (!databaseUrl || !adminEmail) {
    throw new Error(
      "DATABASE_URL and SUPER_ADMIN_EMAIL are required."
    );
  }

  const sql = neon(databaseUrl);

  // Find the existing Better Auth account.
  const users = await sql`
    SELECT id, email
    FROM "user"
    WHERE LOWER(email) = ${adminEmail}
    LIMIT 1
  `;

  if (users.length !== 1) {
    throw new Error(
      "Account not found. Register this email first."
    );
  }

  const userId = String(users[0].id);

  // Never bootstrap if a super admin already exists.
  const existingAdmins = await sql`
    SELECT sm.user_id
    FROM staff_members sm
    JOIN staff_roles sr ON sr.id = sm.role_id
    WHERE sr.name = 'super_admin'
      AND sr.is_system_role = true
    LIMIT 1
  `;

  if (existingAdmins.length > 0) {
    throw new Error(
      "A Super Admin already exists. Bootstrap stopped."
    );
  }

  // Avoid silently changing an existing staff assignment.
  const existingAssignment = await sql`
    SELECT id
    FROM staff_members
    WHERE user_id = ${userId}
    LIMIT 1
  `;

  if (existingAssignment.length > 0) {
    throw new Error(
      "This user already has a staff assignment."
    );
  }

  // Create the protected system role and assign the user.
  // Both writes succeed or fail together.
  await sql.transaction([
    sql`
      INSERT INTO staff_roles (
        name,
        description,
        is_system_role
      )
      VALUES (
        'super_admin',
        'Full café management access',
        true
      )
      ON CONFLICT (name) DO NOTHING
    `,
    sql`
      INSERT INTO staff_members (
        user_id,
        role_id,
        is_active
      )
      SELECT
        ${userId},
        id,
        true
      FROM staff_roles
      WHERE name = 'super_admin'
        AND is_system_role = true
      ON CONFLICT (user_id) DO NOTHING
    `,
  ]);

  // Verify the final assignment.
  const verified = await sql`
    SELECT sm.user_id
    FROM staff_members sm
    JOIN staff_roles sr ON sr.id = sm.role_id
    WHERE sm.user_id = ${userId}
      AND sm.is_active = true
      AND sr.name = 'super_admin'
      AND sr.is_system_role = true
    LIMIT 1
  `;

  if (verified.length !== 1) {
    throw new Error(
      "Super Admin assignment could not be verified."
    );
  }

  console.log("Super Admin created successfully.");
  console.log("Account:", adminEmail);
  console.log("Role: super_admin");
}

main().catch((error) => {
  console.error("Bootstrap failed:", error.message);
  process.exitCode = 1;
});