
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { createAuthMiddleware, APIError } from "better-auth/api";

import { db, sql } from "@/lib/db";
import * as authSchema from "@/db/schema/auth";
import { sendPasswordResetEmail } from "@/lib/email";

// ============================================
// STAFF ACCOUNT CHECK
// ============================================

async function isStaffAccount(
  userId: string
): Promise<boolean> {
  const rows = await sql`
    SELECT id
    FROM staff_members
    WHERE user_id = ${userId}
    LIMIT 1
  `;

  return rows.length > 0;
}

// ============================================
// BETTER AUTH CONFIGURATION
// ============================================

export const auth = betterAuth({
  appName: "Brew & Bean",

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
  }),

  // ==========================================
  // EMAIL AND PASSWORD
  // ==========================================

  emailAndPassword: {
    enabled: true,

    minPasswordLength: 8,
    maxPasswordLength: 128,

    // Reset links expire after 30 minutes.
    resetPasswordTokenExpiresIn: 30 * 60,

    // Invalidate existing sessions after reset.
    revokeSessionsOnPasswordReset: true,

    // ========================================
    // SEND CUSTOMER PASSWORD RESET EMAIL
    // ========================================

    sendResetPassword: async ({ user, url }) => {
      // Block recovery emails for all staff
      // accounts, including inactive staff
      // and the Super Administrator.

      if (await isStaffAccount(user.id)) {
        return;
      }

      await sendPasswordResetEmail({
        email: user.email,
        resetUrl: url,
      });
    },
  },

  // ==========================================
  // AUTHENTICATION SECURITY HOOKS
  // ==========================================

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Normalize email addresses without
      // modifying password values.

      if (
        ctx.path === "/sign-in/email" ||
        ctx.path === "/sign-up/email" ||
        ctx.path === "/request-password-reset" ||
        ctx.path === "/forget-password"
      ) {
        if (
          ctx.body &&
          typeof ctx.body.email === "string"
        ) {
          ctx.body.email = ctx.body.email
            .trim()
            .toLowerCase();
        }
      }

      // ======================================
      // CUSTOMER-ONLY PASSWORD RESET
      // ======================================

      if (ctx.path === "/reset-password") {
        const token =
          ctx.body?.token ?? ctx.query?.token;

        if (
          typeof token !== "string" ||
          token.length === 0
        ) {
          throw new APIError("BAD_REQUEST", {
            message: "Invalid password reset token.",
          });
        }

        const verification =
          await ctx.context.internalAdapter
            .findVerificationValue(
              `reset-password:${token}`
            );

        if (
          !verification ||
          new Date(verification.expiresAt)
            .getTime() <= Date.now()
        ) {
          throw new APIError("BAD_REQUEST", {
            message:
              "Invalid or expired password reset link.",
          });
        }

        const userId = verification.value;

        // Prevent staff password resets even
        // if a reset token has been generated.

        if (await isStaffAccount(userId)) {
          throw new APIError("BAD_REQUEST", {
            message:
              "Invalid or expired password reset link.",
          });
        }

        // Better Auth handles the actual
        // password update and token validation.
      }
    }),
  },

  // ==========================================
  // SESSION CONFIGURATION
  // ==========================================

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
});
