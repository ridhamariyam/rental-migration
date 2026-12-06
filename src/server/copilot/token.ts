import { createHmac } from "node:crypto";

/**
 * The identity Rentque vouches for when it calls the copilot service.
 *
 * The copilot never trusts a shop or branch sent by the browser: this
 * server reads them from the signed-in session and signs them into a
 * short-lived HS256 JWT. The copilot verifies the signature, issuer,
 * audience and expiry, and refuses lifetimes over 5 minutes.
 */
export type CopilotIdentity = {
  shopId: string;
  userId: string;
  role: "admin" | "manager" | "staff";
  outletId: string | null;
};

export const COPILOT_TOKEN_ISSUER = "rentque";
export const COPILOT_TOKEN_AUDIENCE = "rentque-copilot";
export const COPILOT_TOKEN_TTL_SECONDS = 120;

const base64url = (input: string | Buffer) => Buffer.from(input).toString("base64url");

export function signCopilotToken(
  identity: CopilotIdentity,
  secret: string,
  now: Date = new Date(),
): string {
  if (secret.length < 32) {
    throw new Error("COPILOT_TOKEN_SECRET must be at least 32 characters");
  }
  const iat = Math.floor(now.getTime() / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      iss: COPILOT_TOKEN_ISSUER,
      aud: COPILOT_TOKEN_AUDIENCE,
      iat,
      exp: iat + COPILOT_TOKEN_TTL_SECONDS,
      shop_id: identity.shopId,
      user_id: identity.userId,
      role: identity.role,
      // Owners see the whole shop; managers and staff only their branch.
      outlet_id: identity.role === "admin" ? null : identity.outletId,
    }),
  );
  const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest();
  return `${header}.${payload}.${base64url(signature)}`;
}
