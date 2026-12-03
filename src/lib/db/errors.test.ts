import assert from "node:assert/strict";
import test from "node:test";

import { DrizzleQueryError } from "drizzle-orm/errors";
import { isUniqueViolation, uniqueViolation } from "./errors";

const pgUnique = Object.assign(new Error("duplicate key"), {
  code: "23505",
  constraint_name: "customers_phone_unique",
});

test("sees a unique violation through Drizzle's query wrapper", () => {
  // What drizzle-orm 0.45 actually throws: the driver error is on `cause`.
  const wrapped = new DrizzleQueryError("insert …", [], pgUnique);
  assert.equal(isUniqueViolation(wrapped), true);
  assert.deepEqual(uniqueViolation(wrapped), {
    constraint: "customers_phone_unique",
  });
});

test("still recognises a bare driver error", () => {
  assert.equal(isUniqueViolation(pgUnique), true);
});

test("other Postgres errors and plain errors are not unique violations", () => {
  const fk = Object.assign(new Error("fk"), { code: "23503" });
  assert.equal(isUniqueViolation(new DrizzleQueryError("…", [], fk)), false);
  assert.equal(isUniqueViolation(new Error("boom")), false);
  assert.equal(isUniqueViolation(null), false);
  assert.equal(isUniqueViolation("23505"), false);
});
