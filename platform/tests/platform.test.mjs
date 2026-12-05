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

import { demoImpact, footprintFor, impactBands, lifecycleFor } from "../server/impact.mjs";
import { basketScenario } from "../server/personal.mjs";

test("synthetic impact is reproducible, bounded and explicitly labeled", () => {
  const bands = new Set();
  for (let index = 10000000; index < 10000030; index++) {
    const score = demoImpact(String(index));
    assert.deepEqual(score, demoImpact(String(index)));
    assert.equal(score.evidence, "synthetic");
    const [low, high] = impactBands[score.band];
    assert.ok(score.score >= low && score.score <= high);
    bands.add(score.band);
  }
  assert.equal(bands.size, 3);
});

test("lifecycle totals reconcile and mixed-volume baskets report score coverage", () => {
  const product = { code: "3564707117203", ml: 375, packs: 3 };
  const footprint = footprintFor(product);
  const lifecycle = lifecycleFor(footprint);
  assert.equal(lifecycle.length, 5);
  assert.equal(lifecycle.reduce((sum, stage) => sum + stage.carbonGrams, 0), footprint.pack.carbonGrams);
  assert.equal(lifecycle.reduce((sum, stage) => sum + stage.waterMl, 0), footprint.pack.waterMl);
  const summary = basketScenario([product, { code: "3564707117204", packs: 2 }]);
  assert.equal(summary.packs, 5);
  assert.equal(summary.coveredPacks, 3);
  assert.equal(summary.carbonGrams, footprint.pack.carbonGrams * 3);
  assert.equal(summary.ecoScore, 100 - demoImpact(product.code).score);
});
