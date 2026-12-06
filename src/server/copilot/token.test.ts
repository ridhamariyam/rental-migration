import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { COPILOT_TOKEN_TTL_SECONDS, signCopilotToken } from "./token";

const secret = "k".repeat(40);
const now = new Date("2026-12-06T10:00:00Z");
const ids = {
  shopId: "11111111-1111-1111-1111-111111111111",
  userId: "22222222-2222-2222-2222-222222222222",
  outletId: "33333333-3333-3333-3333-333333333333",
};

const decode = (token: string) => {
  const [header, payload, signature] = token.split(".");
  return {
    header: JSON.parse(Buffer.from(header, "base64url").toString()),
    payload: JSON.parse(Buffer.from(payload, "base64url").toString()),
    signature,
    signed: `${header}.${payload}`,
  };
};

test("signs a verifiable HS256 token with the copilot claims", () => {
  const token = decode(signCopilotToken({ ...ids, role: "staff" }, secret, now));
  assert.deepEqual(token.header, { alg: "HS256", typ: "JWT" });
  assert.equal(
    token.signature,
    createHmac("sha256", secret).update(token.signed).digest("base64url"),
  );
  assert.deepEqual(token.payload, {
    iss: "rentque",
    aud: "rentque-copilot",
    iat: 1796551200,
    exp: 1796551200 + COPILOT_TOKEN_TTL_SECONDS,
    shop_id: ids.shopId,
    user_id: ids.userId,
    role: "staff",
    outlet_id: ids.outletId,
  });
});

test("an owner's token is never branch-scoped", () => {
  const token = decode(signCopilotToken({ ...ids, role: "admin" }, secret, now));
  assert.equal(token.payload.outlet_id, null);
});

test("a short secret is refused", () => {
  assert.throws(() => signCopilotToken({ ...ids, role: "admin" }, "short", now), /32 characters/);
});
