import { demoImpact, footprintFor } from "./impact.mjs";
import { readBasket } from "./basket.mjs";

export function basketScenario(lines) {
  let packs = 0,
    coveredPacks = 0,
    carbonGrams = 0,
    waterMl = 0,
    weightedScore = 0;
  for (const line of lines) {
    packs += line.packs;
    const footprint = footprintFor(line);
    if (!footprint) continue;
    coveredPacks += line.packs;
    carbonGrams += footprint.pack.carbonGrams * line.packs;
    waterMl += footprint.pack.waterMl * line.packs;
    weightedScore += demoImpact(line.code).score * line.packs;
  }
  return {
    packs,
    coveredPacks,
    carbonGrams,
    waterMl,
    evidence: "synthetic",
    ecoScore: coveredPacks
      ? Math.round(100 - weightedScore / coveredPacks)
      : null,
  };
}

export async function personalDashboard(db, owner, now = new Date()) {
  const day = 86400000;
  const first = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      6 * day,
  );
  const [basket, activity, comparisons] = await Promise.all([
    readBasket(db, owner),
    db
      .collection("outbox")
      .aggregate([
        { $match: { owner, at: { $gte: first } } },
        {
          $group: {
            _id: {
              day: { $dateToString: { format: "%Y-%m-%d", date: "$at" } },
              kind: "$kind",
            },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    db.collection("decisions").countDocuments({ owner, at: { $gte: first } }),
  ]);
  const byDate = Array.from({ length: 7 }, (_, index) => ({
    day: new Date(first.getTime() + index * day).toISOString().slice(0, 10),
    edits: 0,
    swaps: 0,
    handoffs: 0,
  }));
  for (const row of activity) {
    const date = byDate.find((item) => item.day === row._id.day);
    if (!date) continue;
    if (row._id.kind === "handoff") date.handoffs += row.count;
    else date.edits += row.count;
    if (row._id.kind === "swap") date.swaps += row.count;
  }
  const report = basketScenario(basket.lines);
  return {
    basket: report,
    comparisonCount: comparisons,
    activity: byDate,
    windowDays: 7,
    includesConfirmedPurchases: false,
  };
}
