import "server-only";

import { z } from "zod";
import { SUPER_ADMIN_PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";

/**
 * Validates process.env once at module load. Fail fast on boot rather than
 * hitting an undefined-env-var bug deep inside a request handler.
 */
const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3003"),
  // Platform super admin credentials (Phase 1): intentionally sourced from
  // the environment, not a database row — there is exactly one super admin
  // account for this MVP. See rental-migration/plan.md § Phase 1.
  SUPER_ADMIN_EMAIL: z.email("SUPER_ADMIN_EMAIL must be a valid email"),
  SUPER_ADMIN_PASSWORD: z
    .string()
    .min(
      SUPER_ADMIN_PASSWORD_MIN_LENGTH,
      `SUPER_ADMIN_PASSWORD must be at least ${SUPER_ADMIN_PASSWORD_MIN_LENGTH} characters`,
    ),
  // Uploads (item photos, avatars/logos, booking documents) go to a Railway
  // bucket — S3-compatible object storage in the same project — never local
  // disk: this app runs on ephemeral compute where a local `public/uploads`
  // write wouldn't survive a redeploy or even the next request. See
  // `src/lib/storage.ts`.
  STORAGE_ENDPOINT: z
    .string()
    .url("STORAGE_ENDPOINT must be a valid URL")
    .default("https://t3.storageapi.dev"),
  STORAGE_BUCKET: z.string().min(1, "STORAGE_BUCKET is required"),
  STORAGE_ACCESS_KEY_ID: z.string().min(1, "STORAGE_ACCESS_KEY_ID is required"),
  STORAGE_SECRET_ACCESS_KEY: z
    .string()
    .min(1, "STORAGE_SECRET_ACCESS_KEY is required"),
  // Railway buckets are region-scoped by the bucket itself, so the S3
  // client only needs a placeholder here — `auto` is what Railway's own
  // credentials output reports.
  STORAGE_REGION: z.string().min(1).default("auto"),
  MSG91_AUTHKEY: z.string().default(""),
  MSG91_WHATSAPP_BASE_URL: z
    .string()
    .url("MSG91_WHATSAPP_BASE_URL must be a valid URL")
    .default("https://api.msg91.com/api/v5/whatsapp"),
  // Shared secret the cron/worker must present (as `x-worker-secret`) to
  // trigger `/api/internal/notifications/dispatch`. Previously defaulted
  // to `""`, which meant an operator who never set this could be bypassed
  // by an attacker who simply sent an empty header value — required with
  // a real minimum length now, same floor as `SESSION_SECRET`. Generate
  // with: openssl rand -hex 32
  NOTIFICATION_WORKER_SECRET: z
    .string()
    .min(32, "NOTIFICATION_WORKER_SECRET must be at least 32 characters"),
  // Shared secret MSG91 must include as a `?token=` query param on its
  // webhook callback URL (`/api/webhooks/msg91/whatsapp?token=...`) —
  // MSG91 doesn't sign its webhook payloads, so without this anyone on the
  // internet could POST a forged delivery-status update for any
  // notification whose `crqid`/message id they happened to observe.
  // Generate with: openssl rand -hex 32
  MSG91_WEBHOOK_SECRET: z
    .string()
    .min(32, "MSG91_WEBHOOK_SECRET must be at least 32 characters"),
  // Razorpay — collects the platform subscription payments (signup and
  // renewal) into the platform owner's own Razorpay account. Optional so
  // the app still boots without them; the "Buy" flow then tells visitors
  // online payment is unavailable and points them to WhatsApp instead.
  // Keys: Razorpay Dashboard → Account & Settings → API Keys.
  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  // Webhook secret set when adding `<app>/api/webhooks/razorpay` in the
  // Razorpay dashboard (events: payment.captured, order.paid). Backstop
  // for a buyer who closes the tab before the browser confirms payment.
  RAZORPAY_WEBHOOK_SECRET: z.string().default(""),
  // Rentque Copilot (separate Python service, github.com/ridhamariyam/rentque-copilot).
  // Both empty = the assistant is off and its route answers 404. The
  // secret signs the short-lived identity token the copilot verifies; it
  // must match the copilot service's COPILOT_TOKEN_SECRET (32+ chars).
  // URL is the private-network address, e.g. http://rentque-copilot.railway.internal:8000
  COPILOT_URL: z.string().default(""),
  COPILOT_TOKEN_SECRET: z.string().default(""),
  // The platform owner's own WhatsApp welcome to a business that just
  // bought the software (see `src/server/billing/welcome.ts`). Sent from
  // the platform's MSG91 integrated number with the same MSG91_AUTHKEY —
  // not from any tenant's number. Both left empty = no welcome is sent.
  PLATFORM_WHATSAPP_NUMBER: z.string().default(""),
  PLATFORM_WELCOME_TEMPLATE: z.string().default(""),
  PLATFORM_WELCOME_TEMPLATE_NAMESPACE: z.string().default(""),
  PLATFORM_WELCOME_TEMPLATE_LANGUAGE: z.string().default("en"),
  WHATSAPP_DEFAULT_COUNTRY_CODE: z
    .string()
    .regex(/^\d{1,4}$/, "WHATSAPP_DEFAULT_COUNTRY_CODE must be numeric")
    .default("91"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", z.treeifyError(parsed.error));
  throw new Error("Invalid environment variables — see log above.");
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === "production";
