import { hash } from "./settings.mjs";

export const impactVersion = "synthetic-v1";
export const impactBands = {
  lower: [15, 39],
  moderate: [40, 64],
  higher: [65, 90],
};

export function demoImpact(code) {
  const [group, sample] = hash(`${impactVersion}:${code}`).match(/.{8}/g);
  const band = Object.keys(impactBands)[parseInt(group, 16) % 3];
  const [min, max] = impactBands[band];
  return { score: min + parseInt(sample, 16) % (max - min + 1), band,
    version: impactVersion, evidence: "synthetic" };
}

export async function seedImpact(db) {
  const variants = db.collection("variants");
  const rows = await variants.find({ listed: true, "impact.version": { $ne: impactVersion } },
    { projection: { _id: 1 } }).toArray();
  if (rows.length) await variants.bulkWrite(rows.map(({ _id }) => ({
    updateOne: { filter: { _id }, update: { $set: { impact: demoImpact(_id) } } },
  })));
  await variants.createIndex({ listed: 1, family: 1, "impact.band": 1 });
}

export function footprintFor(row) {
  const ml = Number(row?.ml);
  if (!Number.isFinite(ml) || ml <= 0) return null;
  const impact = row.impact?.score == null ? demoImpact(row._id || row.code) : row.impact;
  const perLitre = {
    carbonGrams: 220 + 16 * impact.score,
    waterMl: 3000 + 420 * impact.score,
  };
  return { evidence: "synthetic", version: impactVersion, perLitre,
    pack: Object.fromEntries(Object.entries(perLitre).map(([key, value]) => [key, Math.round(value * ml / 1000)])) };
}
