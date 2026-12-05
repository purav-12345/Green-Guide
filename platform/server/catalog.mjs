import { footprintFor, lifecycleFor } from "./impact.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { root, hash, fail, policy } from "./settings.mjs";
import { putObject } from "./objects.mjs";

export const normalize = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const families = [
  ["oat", "en:oat-based-drinks", "avoine oat"],
  ["soy", "en:soy-based-drinks", "soja soy"],
  ["almond", "en:almond-based-drinks", "amande almond"],
  ["rice", "en:rice-based-drinks", "riz rice"],
  ["coconut", "en:coconut-based-drinks", "coco coconut"],
  ["pea", "en:pea-based-drinks", "pois pea"],
];
export function amount(row) {
  const quantity = String(row.quantity || "").trim(),
    scale = { ml: 1, cl: 10, l: 1000 };
  const match =
    /^(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(ml|cl|l)\s*[e℮]?$/i.exec(
      quantity,
    );
  if (match)
    return Math.round(
      Number(match[1] || 1) *
        Number(match[2].replace(",", ".")) *
        scale[match[3].toLowerCase()],
    );
  const number = Number(row.amount),
    unit = String(row.unit || "").toLowerCase();
  return !/[x×]/i.test(quantity) && number > 0 && number < 100000 && scale[unit]
    ? Math.round(number * scale[unit])
    : null;
}
async function insert(collection, items) {
  if (items.length)
    await collection.bulkWrite(
      items.map(({ _id, ...data }) => ({
        updateOne: {
          filter: { _id },
          update: { $setOnInsert: { _id, ...data } },
          upsert: true,
        },
      })),
      { ordered: false },
    );
}
export async function seedCatalog(db) {
  const bytes = await readFile(path.join(root, "pilot/data/catalog.json"));
  const agriBytes = await readFile(
    path.join(root, "pilot/data/agribalyse_subset.json"),
  );
  const data = JSON.parse(bytes),
    agri = JSON.parse(agriBytes),
    catalogVersion = hash(bytes),
    knownAt = new Date();
  const variants = data.products.map((row) => {
    const family = families.find(([, tag]) => row.categories.includes(tag));
    return {
      _id: row.code,
      catalogVersion,
      name: row.name,
      brand: row.brand,
      quantity: row.quantity,
      family: family?.[0] || "plant",
      ml: amount(row),
      labels: row.labels || [],
      categories: row.categories || [],
      foodCode: row.food_code,
      source: row.source,
      listed: true,
      image: row.image,
      searchTerms: normalize(
        [
          row.name,
          row.brand,
          row.quantity,
          family?.[2] || "plant vegetal",
        ].join(" "),
      ),
    };
  });
  const offers = data.offers.map((row) => ({
    _id: String(row.id),
    code: row.code,
    cents: row.cents,
    location: row.location,
    currency: row.currency,
    validAt: new Date(row.date + "T00:00:00Z"),
    knownAt,
    stock: "unknown",
    source: `https://prices.openfoodfacts.org/api/v1/prices/${row.id}`,
  }));
  const assessments = data.products
    .filter((row) => agri.records[String(row.food_code)])
    .map((row) => ({
      _id: hash(row.code + hash(agriBytes)),
      code: row.code,
      version: hash(agriBytes),
      validAt: new Date("2023-01-01"),
      knownAt,
      scope: "category",
      unit: "kg CO2e/kg",
      ...agri.records[String(row.food_code)],
    }));
  await Promise.all([
    insert(db.collection("variants"), variants),
    insert(db.collection("offers"), offers),
    insert(db.collection("assessments"), assessments),
  ]);
  const manifest = {
    catalogVersion,
    schema: "green-guide-public-catalog-1",
    importedAt: knownAt,
    source: data.manifest,
    variants: variants.length,
    offers: offers.length,
    assessments: assessments.length,
    objects: {
      catalog: await putObject("datasets", bytes),
      assessments: await putObject("datasets", agriBytes),
    },
  };
  await db
    .collection("datasets")
    .updateOne(
      { _id: catalogVersion },
      { $setOnInsert: manifest },
      { upsert: true },
    );
  await db
    .collection("settings")
    .updateOne(
      { _id: "catalog" },
      {
        $setOnInsert: {
          catalogVersion,
          location: data.manifest.default_location,
        },
      },
      { upsert: true },
    );
  return manifest;
}
export const config = (db) =>
  db.collection("settings").findOne({ _id: "catalog" });
export const comparable = (original, candidate) =>
  Boolean(
    original?.ml &&
      candidate?.ml &&
      original.family !== "plant" &&
      original.family === candidate.family,
  );
export async function currentOffers(
  db,
  codes,
  where,
  asOf = new Date(),
  session,
) {
  if (!codes.length) return new Map();
  const rows = await db
    .collection("offers")
    .aggregate(
      [
        {
          $match: {
            code: { $in: codes },
            location: where,
            validAt: { $lte: asOf },
            knownAt: { $lte: asOf },
          },
        },
        { $sort: { validAt: -1, knownAt: -1, _id: -1 } },
        { $group: { _id: "$code", offer: { $first: "$$ROOT" } } },
      ],
      { session },
    )
    .toArray();
  return new Map(rows.map((item) => [item._id, item.offer]));
}
export function view(row, offer) {
  return {
    code: row._id,
    name: row.name,
    brand: row.brand,
    quantity: row.quantity,
    family: row.family,
    ml: row.ml,
    labels: row.labels,
    impact: row.impact || null,
    footprint: footprintFor(row),
    image: row.image,
    source: row.source,
    offer: offer || null,
    pricePerL:
      offer && row.ml ? Math.round((1000 * offer.cents) / row.ml) : null,
  };
}
export async function search(
  db,
  { query = "", family, impact, limit = 18, where } = {},
) {
  const match = { listed: true, ...(family ? { family } : {}), ...(impact ? { "impact.band": impact } : {}) };
  const safe = normalize(query).slice(0, 120),
    c = db.collection("variants");
  let rows;
  if (/^\d{8,14}$/.test(query.trim()))
    rows = await c
      .find({ ...match, _id: query.trim() })
      .limit(1)
      .toArray();
  else if (safe)
    rows = await c
      .find({ ...match, $text: { $search: safe } })
      .sort({ score: { $meta: "textScore" } })
      .limit(limit)
      .toArray();
  else
    rows = await c
      .find(match)
      .sort({ family: 1, name: 1, _id: 1 })
      .limit(250)
      .toArray();
  const place = where || (await config(db)).location,
    prices = await currentOffers(
      db,
      rows.map((item) => item._id),
      place,
    );
  const result = rows.map((row) => view(row, prices.get(row._id)));
  if (!safe)
    result.sort(
      (a, b) =>
        Number(!!b.offer) - Number(!!a.offer) ||
        Number(!!b.image) - Number(!!a.image),
    );
  return result.slice(0, limit);
}
export async function alternatives(
  db,
  code,
  { where, labels = [], maxCents, asOf = new Date(), limit = 6, owner } = {},
) {
  const variant = await db
    .collection("variants")
    .findOne({ _id: code, listed: true });
  if (!variant) throw fail(404, "Product not found.");
  const state = await config(db),
    place = where || state.location;
  const [active, stage] = await Promise.all(
    ["activeRelease", "stagedRelease"].map((_id) =>
      db.collection("settings").findOne({ _id }),
    ),
  );
  const selected =
    owner &&
    stage?.mode === "canary" &&
    parseInt(hash(owner).slice(0, 6), 16) % 100 < stage.percent;
  const release = selected ? stage : active;
  if (stage?.mode === "shadow") {
    const started = Date.now();
    void db
      .collection("features")
      .findOne({ release: stage.release, code }, { timeoutMS: 150 })
      .then((shadow) =>
        db
          .collection("releaseObservations")
          .updateOne(
            { _id: stage.release },
            {
              $inc: {
                comparisons: 1,
                candidateCoverage: shadow?.candidates.length ? 1 : 0,
                lookupMilliseconds: Date.now() - started,
              },
            },
            { upsert: true, timeoutMS: 150 },
          ),
      )
      .catch((error) =>
        console.warn(
          JSON.stringify({ component: "shadow_lookup", error: error.name }),
        ),
      );
  }
  const feature =
    release &&
    (await db
      .collection("features")
      .findOne({ release: release.release, code }, { timeoutMS: 150 })
      .catch((error) => {
        if (error.name !== "MongoOperationTimeoutError" && error.code !== 50)
          throw error;
        return null;
      }));
  const valid =
    feature?.catalogVersion === state.catalogVersion &&
    feature?.featureSchema === release?.featureSchema;
  const possible =
    variant.ml && variant.family !== "plant"
      ? await db
          .collection("variants")
          .find({
            _id: valid ? { $in: feature.candidates } : { $ne: code },
            family: variant.family,
            listed: true,
            ...(labels.length ? { labels: { $all: labels } } : {}),
          })
          .limit(40)
          .toArray()
      : [];
  const codes = [code, ...possible.map((item) => item._id)];
  const prices = await currentOffers(db, codes, place, asOf);
  const evidence = await db
    .collection("assessments")
    .aggregate([
      {
        $match: {
          code: { $in: codes },
          validAt: { $lte: asOf },
          knownAt: { $lte: asOf },
          withdrawnAt: { $exists: false },
        },
      },
      { $sort: { knownAt: -1 } },
      { $group: { _id: "$code", item: { $first: "$$ROOT" } } },
    ])
    .toArray();
  const key = hash(
    JSON.stringify({
      code,
      policy,
      impactVersion: variant.impact?.version,
      footprintSchema: 2,
      place,
      labels: [...labels].sort(),
      maxCents,
      limit,
      release: valid ? release.release : null,
      offers: [...prices.values()].map((o) => o._id).sort(),
      evidence: evidence.map((x) => x.item._id).sort(),
    }),
  );
  const cached = await db
    .collection("comparisonCache")
    .findOne({ _id: key, expiresAt: { $gt: new Date() } });
  if (cached) return { ...cached.result, cached: true };
  const reference = new Map(evidence.map((row) => [row._id, row.item]));
  const candidates = possible
    .filter((row) => comparable(variant, row))
    .map((row) => view(row, prices.get(row._id)))
    .filter(
      (row) =>
        row.offer &&
        row.offer.stock !== "out" &&
        row.pricePerL !== null &&
        (maxCents === undefined || row.offer.cents <= maxCents),
    )
    .sort((a, b) => a.pricePerL - b.pricePerL || a.name.localeCompare(b.name))
    .slice(0, limit);
  const original = view(variant, prices.get(code));
  const result = {
    id: key,
    lifecycle: lifecycleFor(original.footprint),
    original,
    candidates: candidates.map((row) => ({
      ...row,
      reason: "Same beverage family with a comparable pack volume",
      assessment: reference.get(row.code) || null,
    })),
    assessment: reference.get(code) || null,
    place,
    policy,
    release: valid ? release.release : null,
    priceBasis: "Historical observed price",
  };
  await db
    .collection("comparisonCache")
    .updateOne(
      { _id: key },
      { $set: { result, expiresAt: new Date(Date.now() + 300000) } },
      { upsert: true },
    );
  return { ...result, cached: false };
}
