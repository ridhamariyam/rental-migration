import { env } from "@/lib/env";

type CopilotUser = {
  role: string;
  shopIsDemo: boolean;
};

const COPILOT_ROLES = new Set(["admin", "manager", "staff"]);

/**
 * Who sees Rentque Copilot. First rollout: the shared demo shop only, so
 * no real client's data is sent to the language model. The copilot service
 * enforces the same rule with its own shop allowlist.
 */
export function isCopilotEnabledFor(
  user: CopilotUser,
  config: { url: string; secret: string } = {
    url: env.COPILOT_URL,
    secret: env.COPILOT_TOKEN_SECRET,
  },
): boolean {
  return (
    Boolean(config.url && config.secret.length >= 32) &&
    user.shopIsDemo &&
    COPILOT_ROLES.has(user.role)
  );
}
