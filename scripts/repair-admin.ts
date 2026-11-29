import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: ".env.local" });

async function main() {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL ||
    process.env.ALLOW_ADMIN_REPAIR !== "true"
  ) {
    throw new Error("Local admin repair is not enabled.");
  }

  const url = process.env.DATABASE_URL;
  const oldEmail = process.env.OLD_ADMIN_EMAIL
    ?.trim().toLowerCase();
  const newEmail = process.env.NEW_ADMIN_EMAIL
    ?.trim().toLowerCase();
  const password = process.env.NEW_ADMIN_PASSWORD;

  if (!url || !oldEmail || !newEmail || !password) {
    throw new Error("Missing repair environment variables.");
  }

  if (
    oldEmail === newEmail ||
    password.length < 12
  ) {
    throw new Error(
      "Use different emails and a password of at least 12 characters."
    );
  }

  const sql = neon(url);

  const oldUsers = await sql`
    SELECT u.id
    FROM "user" u
    JOIN staff_members sm ON sm.user_id = u.id
    JOIN staff_roles sr ON sr.id = sm.role_id
    WHERE LOWER(u.email) = ${oldEmail}
      AND sr.name = 'super_admin'
      AND sr.is_system_role = true
      AND sm.is_active = true
  `;

  if (oldUsers.length !== 1) {
    throw new Error("Existing Super Admin not found.");
  }

  const existingNewUser = await sql`
    SELECT id FROM "user"
    WHERE LOWER(email) = ${newEmail}
    LIMIT 1
  `;

  if (existingNewUser.length) {
    throw new Error(
      "New admin email already exists. Use an unused email."
    );
  }

  // Use Better Auth to create a new identity,
  // including securely hashed credentials.
  const { auth } = await import("../src/lib/auth");

  const created = await auth.api.signUpEmail({
    body: {
      name: "Brew & Bean Administrator",
      email: newEmail,
      password,
    },
  });

  if (!created.user?.id) {
    throw new Error("New account creation failed.");
  }

  const oldId = String(oldUsers[0].id);
  const newId = created.user.id;

  // Assign the new admin, remove the old assignment,
  // and revoke existing sessions atomically.
  await sql.transaction([
    sql`
      INSERT INTO staff_members (
        user_id, role_id, is_active
      )
      SELECT ${newId}, id, true
      FROM staff_roles
      WHERE name = 'super_admin'
        AND is_system_role = true
    `,
    sql`
      DELETE FROM staff_members
      WHERE user_id = ${oldId}
        AND role_id IN (
          SELECT id FROM staff_roles
          WHERE name = 'super_admin'
            AND is_system_role = true
        )
    `,
    sql`
      DELETE FROM "session"
      WHERE "userId" IN (${oldId}, ${newId})
    `,
  ]);

  console.log("Administrator identity repaired.");
  console.log("New Super Admin:", newEmail);
  console.log("Old account is now a customer again.");
}

main().catch((error) => {
  console.error("Repair failed:", error);
  process.exitCode = 1;
});