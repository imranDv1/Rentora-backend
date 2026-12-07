import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { admin, emailOTP } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { Resend } from "resend";
import { createDatabase } from "../db";
import * as schema from "../db/schema";
import { normalizeOrigin, parseOrigins } from "./origins";

/**
 * Bindings used by auth. On Cloudflare these come from the Worker `env`
 * (vars, secrets, and `.env` / `.dev.vars` in local dev).
 */
export interface AuthBindings {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  DATABASE_URL: string;
  RESEND_API_KEY: string;
  EMAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FRONTEND_URL?: string;
  TRUSTED_ORIGINS?: string;
  UPLOADTHING_TOKEN?: string;
  ADMIN_EMAILS?: string;
}

export function parseAdminEmails(value?: string): string[] {
  return Array.from(
    new Set(
      (value ?? "")
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
  );
}

type OtpType =
  | "sign-in"
  | "email-verification"
  | "forget-password"
  | "change-email";

function buildOtpEmail({ otp, type }: { otp: string; type: OtpType }) {
  const copy = {
    "sign-in": {
      subject: `${otp} is your Rentora sign-in code`,
      heading: "Sign in to Rentora",
      intro: "Use the code below to sign in. It expires in 5 minutes.",
    },
    "email-verification": {
      subject: `${otp} is your Rentora verification code`,
      heading: "Verify your email",
      intro: "Use the code below to verify your email address.",
    },
    "forget-password": {
      subject: `${otp} is your Rentora password reset code`,
      heading: "Reset your password",
      intro: "Use the code below to reset your password.",
    },
    "change-email": {
      subject: `${otp} is your Rentora email change code`,
      heading: "Confirm your new email",
      intro: "Use the code below to confirm your new email address.",
    },
  }[type];

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f4f6f2;font-family:Manrope,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#18211c;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f2;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #e4e9e1;border-radius:20px;padding:40px 32px;">
            <tr>
              <td align="center" style="padding-bottom:8px;">
                <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#0b4234;">Rentora</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:16px 0 8px;">
                <div style="font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#18211c;">${copy.heading}</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-bottom:24px;">
                <p style="margin:0;font-size:14px;line-height:1.6;color:#6b756e;">${copy.intro}</p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-bottom:24px;">
                <div style="display:inline-block;padding:16px 28px;border-radius:14px;background:#eef6f2;border:1px solid #cfe6db;font-size:34px;font-weight:800;letter-spacing:0.32em;color:#0b4234;">${otp}</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-bottom:8px;">
                <p style="margin:0;font-size:12px;line-height:1.6;color:#8a938c;">If you didn't request this code, you can safely ignore this email. Never share this code with anyone.</p>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 0;font-size:11px;color:#8a938c;">Rentora · Curated rental homes</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = `${copy.heading}\n\n${copy.intro}\n\nYour code: ${otp}\n\nIf you didn't request this code, you can ignore this email. Never share it with anyone.`;

  return { subject: copy.subject, html, text };
}

export function createAuth(bindings: AuthBindings) {
  const frontendUrl = normalizeOrigin(bindings.FRONTEND_URL) ??
    "http://localhost:3000";
  const database = createDatabase(bindings.DATABASE_URL);
  const adminEmails = parseAdminEmails(bindings.ADMIN_EMAILS);

  const trustedOrigins = parseOrigins([
    frontendUrl,
    bindings.BETTER_AUTH_URL,
    bindings.TRUSTED_ORIGINS,
  ]);

  async function resolveSignupRole(email: string): Promise<string> {
    if (adminEmails.includes(email.toLowerCase())) return "admin";

    try {
      const existingAdmin = await database
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(eq(schema.user.role, "admin"))
        .limit(1);

      // First-admin bootstrap: if no administrator exists yet, the first
      // account to sign up becomes one. Explicit ADMIN_EMAILS always wins.
      return existingAdmin.length === 0 ? "admin" : "user";
    } catch (error) {
      console.error("Could not inspect admin role during signup", error);
      return "user";
    }
  }

  async function sendOtpEmail({
    email,
    otp,
    type,
  }: {
    email: string;
    otp: string;
    type: OtpType;
  }) {
    if (!bindings.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY is missing. Add it to .env / .dev.vars.");
    }

    const resend = new Resend(bindings.RESEND_API_KEY);
    const from = bindings.EMAIL_FROM ?? "Rentora <onboarding@resend.dev>";
    const { subject, html, text } = buildOtpEmail({ otp, type });

    const { error } = await resend.emails.send({
      from,
      to: email,
      subject,
      html,
      text,
    });

    if (error) {
      throw new Error(`Could not send OTP email: ${error.message}`);
    }
  }

  return betterAuth({
    appName: "Rentora",
    // When using Next.js rewrites/proxy, baseURL must be the public frontend
    // origin so OAuth callbacks and cookies use the same domain the browser sees.
    baseURL: normalizeOrigin(bindings.BETTER_AUTH_URL) ?? frontendUrl,
    secret: bindings.BETTER_AUTH_SECRET,
    trustedOrigins,
    database: drizzleAdapter(database, {
      provider: "pg",
      schema,
    }),
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const role = await resolveSignupRole(user.email);
            return { data: { ...user, role } };
          },
        },
      },
    },
    emailAndPassword: {
      enabled: false,
    },
    socialProviders:
      bindings.GOOGLE_CLIENT_ID && bindings.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: bindings.GOOGLE_CLIENT_ID,
              clientSecret: bindings.GOOGLE_CLIENT_SECRET,
              prompt: "select_account",
            },
          }
        : {},
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        async sendVerificationOTP({ email, otp, type }) {
          await sendOtpEmail({ email, otp, type });
        },
      }),
      admin(),
    ],
    advanced: {
      ipAddress: {
        // Workers don't populate X-Forwarded-For. Using Cloudflare's header
        // keeps rate limiting per-client instead of one shared bucket.
        ipAddressHeaders: ["cf-connecting-ip"],
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
