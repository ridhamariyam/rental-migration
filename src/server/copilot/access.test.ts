import assert from "node:assert/strict";
import test from "node:test";

import { isCopilotEnabledFor } from "./access";

const on = { url: "http://copilot.internal:8000", secret: "k".repeat(40) };

test("only the demo shop's business users get the copilot", () => {
  assert.equal(isCopilotEnabledFor({ role: "admin", shopIsDemo: true }, on), true);
  assert.equal(isCopilotEnabledFor({ role: "staff", shopIsDemo: true }, on), true);
  assert.equal(isCopilotEnabledFor({ role: "admin", shopIsDemo: false }, on), false);
  assert.equal(isCopilotEnabledFor({ role: "super_admin", shopIsDemo: true }, on), false);
  assert.equal(isCopilotEnabledFor({ role: "customer", shopIsDemo: true }, on), false);
});

test("off unless both the URL and a strong secret are configured", () => {
  const demoOwner = { role: "admin", shopIsDemo: true };
  assert.equal(isCopilotEnabledFor(demoOwner, { url: "", secret: on.secret }), false);
  assert.equal(isCopilotEnabledFor(demoOwner, { url: on.url, secret: "" }), false);
  assert.equal(isCopilotEnabledFor(demoOwner, { url: on.url, secret: "short" }), false);
});
