import { hash, fail, pipeline, integer } from "./settings.mjs";
import { putObject } from "./objects.mjs";
import { comparable, config, currentOffers } from "./catalog.mjs";
import { readBasket } from "./basket.mjs";

export async function enqueue(db, { type, owner, payload, trace }) {
  const stable = JSON.stringify({ type, owner, payload, pipeline });
  const id = hash(stable),
    now = new Date();
  const job = await db.collection("jobs").findOneAndUpdate(
    { _id: id },
    {
      $setOnInsert: {
        type,
        owner,
        payload,
        pipeline,
        trace,
        status: "queued",
        attempts: 0,
        createdAt: now,
        nextAt: now,
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  return jobView(job);
}
export function jobView(job) {
  return {
    id: job._id,
    type: job.type,
    status: job.status,
    attempts: job.attempts,
    createdAt: job.createdAt,
    result: job.result,
    error: job.error,
    trace: job.trace,
  };
}
export async function upload(db, owner, type, bytes, contentType, trace) {
  const media = contentType.split(";")[0];
  const signatures = {
    "image/jpeg": (b) => b[0] === 255 && b[1] === 216,
    "image/png": (b) =>
      b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/webp": (b) =>
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP",
    "application/pdf": (b) => b.toString("ascii", 0, 5) === "%PDF-",
  };
  if (
    !Buffer.isBuffer(bytes) ||
    !signatures[media]?.(bytes) ||
    (type === "photo" && media === "application/pdf")
  )
    throw fail(
      400,
      "Choose a supported JPEG, PNG, WebP or a PDF for document processing.",
    );
  const reference = await putObject(
    "upload-" + hash(owner).slice(0, 20),
    bytes,
  );
  return enqueue(db, { type, owner, payload: { reference, media }, trace });
}

export async function optimizeJob(db, owner, input, trace) {
  const basket = await readBasket(db, owner);
  if (input.revision !== basket.revision)
    throw fail(409, "Refresh the basket before creating a plan.");
  if (!basket.lines.length) throw fail(400, "Add a product before planning.");
  const budget = integer(input.budget, 0, 1000000, "Budget in cents");
  const maxChanges = integer(
    input.maxChanges ?? basket.lines.length,
    0,
    basket.lines.length,
    "Change limit",
  );
  const setting = await config(db);
  const variants = db.collection("variants");
  const originals = await variants
    .find({ listed: true, _id: { $in: basket.lines.map((line) => line.code) } })
    .toArray();
  const map = new Map(originals.map((row) => [row._id, row]));
  const eligibleFamilies = [
    ...new Set(
      basket.lines
        .filter((line) => !line.locked && line.ml)
        .map((line) => map.get(line.code)?.family)
        .filter((family) => family && family !== "plant"),
    ),
  ];
  const replacements = eligibleFamilies.length
    ? await variants
        .find({
          listed: true,
          family: { $in: eligibleFamilies },
          _id: { $nin: originals.map((row) => row._id) },
        })
        .sort({ _id: 1 })
        .limit(480)
        .toArray()
    : [];
  const rows = [...originals, ...replacements];
  const prices = await currentOffers(
    db,
    rows.map((row) => row._id),
    basket.location,
  );
  const groups = basket.lines.map((old) => {
    const original = map.get(old.code);
    const need = old.ml ? old.ml * old.packs : null;
    const available = rows
      .filter(
        (r) =>
          r._id === old.code ||
          (!old.locked && need && comparable(original, r)),
      )
      .flatMap((r) => {
        const offer = prices.get(r._id);
        if (!offer || offer.stock === "out") return [];
        const packs = r._id === old.code ? old.packs : Math.ceil(need / r.ml);
        if (packs > 100) return [];
        return [
          {
            original: old.code,
            code: r._id,
            name: r.name,
            packs,
            cents: packs * offer.cents,
            offerId: offer._id,
            change: r._id !== old.code,
          },
        ];
      })
      .sort((a, b) => a.cents - b.cents || a.code.localeCompare(b.code));
    const keep = available.find((row) => !row.change);
    return [
      ...(keep ? [keep] : []),
      ...available.filter((row) => row.change).slice(0, keep ? 23 : 24),
    ];
  });
  return enqueue(db, {
    type: "optimize",
    owner,
    trace,
    payload: {
      groups,
      revision: basket.revision,
      budget,
      maxChanges,
      catalogVersion: setting.catalogVersion,
      goal: input.goal === "fewest" ? "fewest" : "lowest",
    },
  });
}
