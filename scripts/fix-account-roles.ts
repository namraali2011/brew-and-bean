import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: ".env.local" });

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("This repair is for local development only.");
  }

  const url = process.env.DATABASE_URL;
  const customerEmail = process.env.CUSTOMER_EMAIL
    ?.trim().toLowerCase();
  const adminEmail = process.env.ADMIN_EMAIL
    ?.trim().toLowerCase();

  if (!url || !customerEmail || !adminEmail) {
    throw new Error("Missing database URL or account emails.");
  }

  if (customerEmail === adminEmail) {
    throw new Error("Customer and admin must use different emails.");
  }

  const sql = neon(url);

  const users = await sql`
    SELECT id, LOWER(email) AS email
    FROM "user"
    WHERE LOWER(email) IN (${customerEmail}, ${adminEmail})
  `;

  if (users.length !== 2) {
    throw new Error(
      "Both accounts must already exist. No changes made."
    );
  }

  const customer = users.find(
    (u) => u.email === customerEmail
  );
  const admin = users.find(
    (u) => u.email === adminEmail
  );

  if (!customer || !admin) {
    throw new Error("Could not identify both accounts.");
  }

  const customerId = String(customer.id);
  const adminId = String(admin.id);

  const roles = await sql`
    SELECT id
    FROM staff_roles
    WHERE name = 'super_admin'
      AND is_system_role = true
  `;

  if (roles.length !== 1) {
    throw new Error(
      "Expected exactly one protected super_admin role."
    );
  }

  const roleId = String(roles[0].id);

  const assignments = await sql`
    SELECT user_id, role_id
    FROM staff_members
    WHERE user_id IN (${customerId}, ${adminId})
  `;

  // Refuse to overwrite unrelated staff roles.
  if (
    assignments.some(
      (a) => String(a.role_id) !== roleId
    )
  ) {
    throw new Error(
      "One account has another staff role. Manual review required."
    );
  }

  const otherAdmins = await sql`
    SELECT user_id
    FROM staff_members
    WHERE role_id = ${roleId}
      AND user_id NOT IN (${customerId}, ${adminId})
  `;

  if (otherAdmins.length > 0) {
    throw new Error(
      "An additional Super Admin exists. Manual review required."
    );
  }

  console.log("Customer:", customerEmail);
  console.log("Administrator:", adminEmail);

  // Atomic role correction and session revocation.
  await sql.transaction([
    sql`
      DELETE FROM staff_members
      WHERE user_id = ${customerId}
        AND role_id = ${roleId}
    `,
    sql`
      INSERT INTO staff_members (
        user_id, role_id, is_active
      )
      VALUES (${adminId}, ${roleId}, true)
      ON CONFLICT (user_id)
      DO UPDATE SET
        role_id = EXCLUDED.role_id,
        is_active = true
    `,
    sql`
    DELETE FROM "session"
    WHERE user_id IN (${customerId}, ${adminId})
    `,
  ]);

  const verified = await sql`
    SELECT u.email, sr.name AS role
    FROM staff_members sm
    JOIN "user" u ON u.id = sm.user_id
    JOIN staff_roles sr ON sr.id = sm.role_id
    WHERE sm.user_id IN (${customerId}, ${adminId})
  `;

  const adminIsCorrect = verified.some(
    (r) =>
      String(r.email).toLowerCase() === adminEmail &&
      r.role === "super_admin"
  );

  const customerHasStaffRole = verified.some(
    (r) =>
      String(r.email).toLowerCase() === customerEmail
  );

  if (!adminIsCorrect || customerHasStaffRole) {
    throw new Error(
      "Post-repair verification failed. Inspect NeonDB."
    );
  }

  console.log("SUCCESS: Role assignment repaired.");
  console.log("Customer: no staff role");
  console.log("Administrator: super_admin");
  console.log("Existing sessions revoked.");
}

main().catch((error) => {
  console.error("Repair failed:", error);
  process.exitCode = 1;
});