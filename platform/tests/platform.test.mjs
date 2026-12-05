import { test } from "node:test";
import assert from "node:assert/strict";
import { amount, normalize, view } from "../server/catalog.mjs";
import { hash } from "../server/settings.mjs";

test("pack sizes normalize consistently without interpreting ambiguous multipacks", () => {
  assert.equal(amount({ quantity: "3 x 25 cl" }), 750);
  assert.equal(amount({ quantity: "1,5 L" }), 1500);
  assert.equal(
    amount({ quantity: "12 x 1 L (special)", amount: 1, unit: "l" }),
    null,
  );
  assert.equal(normalize("Boisson à l’avoine!"), "boisson a l avoine");
});
test("a missing offer is visible and a comparable offer uses integer minor units", () => {
  const product = { ml: 750, _id: "123" };
  assert.equal(view(product, null).pricePerL, null);
  assert.equal(view(product, { cents: 299 }).pricePerL, 399);
  assert.equal(hash("snapshot").length, 64);
});
