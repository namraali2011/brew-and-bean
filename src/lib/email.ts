
import "server-only";
import { Resend } from "resend";

interface PasswordResetEmailProps {
  email: string;
  resetUrl: string;
}

export async function sendPasswordResetEmail({
  email,
  resetUrl,
}: PasswordResetEmailProps): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const sender = process.env.EMAIL_FROM;

  if (!apiKey || !sender) {
    throw new Error(
      "Email delivery is not configured."
    );
  }

  const resend = new Resend(apiKey);

  const { error } = await resend.emails.send({
    from: sender,
    to: email.trim().toLowerCase(),
    subject: "Reset your Brew & Bean password",

    text: `
Brew & Bean — Password Recovery

We received a request to reset your account password.

Use the following link to create a new password:

${resetUrl}

This link expires in 30 minutes.

If you did not request a password reset,
you can safely ignore this email.

Brew & Bean
Your Everyday Ritual
    `.trim(),
  });

  if (error) {
    console.error(
      "Password recovery email delivery failed:",
      error.name
    );

    throw new Error(
      "Unable to send password recovery email."
    );
  }
}
