import { clerkOwner } from "./accounts.mjs";
import { hash, fail, integer, policy, token } from "./settings.mjs";
import { currentOffers, config, view, comparable } from "./catalog.mjs";
import { transaction } from "./store.mjs";

export async function identity(db, req, res, create = true) {
  const account = await clerkOwner(req, { strict: true });
  if (account) return account;
  const existing = req.headers.cookie?.match(
    /(?:^|;\s*)gg_platform=([a-zA-Z0-9_-]{32})(?:;|$)/,
  )?.[1];
  const session =
    existing &&
    (await db
      .collection("sessions")
      .findOne({ _id: hash(existing), expiresAt: { $gt: new Date() } }));
  if (session) return session.owner;
  if (!create) return null;
  const secret = token(),
    owner = token();
  await db
    .collection("sessions")
    .insertOne({
      _id: hash(secret),
      owner,
      expiresAt: new Date(Date.now() + 30 * 86400000),
    });
  const secure = process.env.GREEN_GUIDE_SECURE_COOKIE === "1" || req.secure;
  res.cookie("gg_platform", secret, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    maxAge: 30 * 86400000,
    path: "/",
  });
  return owner;
}
export async function readBasket(db, owner, session) {
  const basket = await db
    .collection("baskets")
    .findOne({ _id: owner }, { session });
  return (
    basket || { revision: 0, lines: [], location: (await config(db)).location }
  );
}
const total = (lines) =>
  lines.reduce((sum, line) => sum + line.offer.cents * line.packs, 0);
const publicBasket = (basket) => ({
  revision: basket.revision,
  lines: basket.lines,
  location: basket.location,
  total: total(basket.lines),
});
export async function basketView(db, owner) {
  return publicBasket(await readBasket(db, owner));
}

async function resolve(db, basket, code, requestedOffer, session) {
  if (!/^\d{8,14}$/.test(code)) throw fail(400, "Use a catalog barcode.");
  const variant = await db
    .collection("variants")
    .findOne({ _id: code, listed: true }, { session });
  const offer = (
    await currentOffers(db, [code], basket.location, new Date(), session)
  ).get(code);
  if (!variant || !offer || offer.stock === "out")
    throw fail(409, "This item has no eligible offer at this location.");
  if (typeof requestedOffer !== "string" || requestedOffer !== offer._id)
    throw fail(
      409,
      "The offer changed. Review the updated price before applying it.",
      { offer, code },
    );
  return view(variant, offer);
}

export async function mutateBasket({ db, client }, owner, input, key, trace) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(key || ""))
    throw fail(400, "An idempotency key is required.");
  integer(input.revision, 0, 1e9, "Basket revision");
  const eventId = hash(owner + ":" + key),
    fingerprint = hash(JSON.stringify(input));
  return transaction(client, async (session) => {
    const receipts = db.collection("mutations");
    const replay = await receipts.findOne({ _id: eventId }, { session });
    if (replay) {
      if (replay.fingerprint !== fingerprint)
        throw fail(409, "This idempotency key belongs to another edit.");
      return { ...replay.result, replayed: true };
    }
    const basket = await readBasket(db, owner, session);
    if (basket.revision !== input.revision)
      throw fail(409, "Your list changed. Reload it before editing.", {
        current: publicBasket(basket),
      });
    let lines = [...basket.lines];
    if (input.action === "apply_plan") {
      const job = await db
        .collection("jobs")
        .findOne(
          { _id: input.job, owner, type: "optimize", status: "completed" },
          { session },
        );
      if (!job?.result?.lines)
        throw fail(409, "There is no eligible plan to apply.");
      if (job.payload.revision !== basket.revision)
        throw fail(409, "This plan belongs to an earlier basket revision.");
      if (job.payload.catalogVersion !== (await config(db)).catalogVersion)
        throw fail(409, "The catalog changed. Create another plan.");
      lines = [];
      for (const planned of job.result.lines) {
        const product = await resolve(
          db,
          basket,
          planned.code,
          planned.offerId,
          session,
        );
        const original = basket.lines.find(
          (row) => row.code === planned.original,
        );
        if (
          !original ||
          (original.code !== product.code &&
            (original.locked || !comparable(original, product)))
        )
          throw fail(409, "The proposed substitution is no longer eligible.");
        lines.push({
          ...product,
          packs: integer(planned.packs, 1, 100, "Packs"),
          locked: original.locked,
        });
      }
      if (total(lines) > job.payload.budget)
        throw fail(409, "The plan exceeds its confirmed budget.");
    } else {
      const index = lines.findIndex((row) => row.code === input.code);
      const old = lines[index];
      if (input.action === "remove") {
        if (!old) throw fail(404, "Item not in your list.");
        lines.splice(index, 1);
      } else if (input.action === "lock") {
        if (!old || typeof input.locked !== "boolean")
          throw fail(400, "Choose a list item and its lock setting.");
        lines[index] = { ...old, locked: input.locked };
      } else if (input.action === "set") {
        const variant = await resolve(
          db,
          basket,
          input.code,
          input.offerId,
          session,
        );
        const record = {
          ...variant,
          packs: integer(input.packs, 1, 100, "Packs"),
          locked: old?.locked || false,
        };
        if (old) lines[index] = record;
        else lines.push(record);
      } else if (input.action === "swap") {
        if (!old || old.locked)
          throw fail(409, "This item is missing or locked.");
        const variant = await resolve(
          db,
          basket,
          input.nextCode,
          input.offerId,
          session,
        );
        if (!comparable(old, variant))
          throw fail(
            409,
            "The substitute must have the same beverage family and a comparable volume.",
          );
        lines.splice(index, 1, {
          ...variant,
          packs: integer(
            Math.ceil((old.packs * old.ml) / variant.ml),
            1,
            100,
            "Packs",
          ),
          locked: false,
        });
      } else throw fail(400, "Unknown basket action.");
    }
    const merged = new Map();
    for (const line of lines) {
      const prior = merged.get(line.code);
      merged.set(
        line.code,
        prior
          ? {
              ...line,
              packs: integer(prior.packs + line.packs, 1, 100, "Packs"),
              locked: prior.locked || line.locked,
            }
          : line,
      );
    }
    lines = [...merged.values()];
    if (lines.length > 12)
      throw fail(400, "Lists support up to 12 distinct products.");
    const next = {
      _id: owner,
      revision: basket.revision + 1,
      location: basket.location,
      lines,
      updatedAt: new Date(),
    };
    // Matching revision plus the transaction prevents concurrent basket edits and their events from diverging.
    await db
      .collection("baskets")
      .replaceOne(
        {
          _id: owner,
          ...(basket.revision ? { revision: basket.revision } : {}),
        },
        next,
        { upsert: !basket.revision, session },
      );
    const result = publicBasket(next);
    await db
      .collection("outbox")
      .insertOne(
        {
          _id: eventId,
          owner,
          kind: input.action,
          at: new Date(),
          trace,
          revision: next.revision,
          total: result.total,
        },
        { session },
      );
    await receipts.insertOne(
      { _id: eventId, fingerprint, result, at: new Date() },
      { session },
    );
    return result;
  });
}
export async function handoff(context, owner, revision, trace) {
  integer(revision, 0, 1e9, "Basket revision");
  return transaction(context.client, async (session) => {
    const db = context.db,
      basket = await readBasket(db, owner, session);
    if (revision !== basket.revision)
      throw fail(409, "The basket changed. Refresh before preparing the list.");
    if (!basket.lines.length)
      throw fail(400, "Add an item to your list first.");
    const items = [];
    for (const line of basket.lines) {
      const candidate = await resolve(
        db,
        basket,
        line.code,
        line.offer._id,
        session,
      );
      items.push({
        name: line.name,
        packs: line.packs,
        price: line.offer.cents,
        offer: candidate.offer.source,
        code: line.code,
      });
    }
    const id = token();
    await db
      .collection("outbox")
      .insertOne(
        {
          _id: id,
          owner,
          kind: "handoff",
          at: new Date(),
          trace,
          revision,
          total: total(basket.lines),
        },
        { session },
      );
    return {
      id,
      items,
      total: total(basket.lines),
      note: "Prices were observed historically. Confirm price and availability with the retailer.",
    };
  });
}
export async function compareDecision(db, owner, result, trace) {
  if (!owner) return;
  await db
    .collection("decisions")
    .insertOne({
      owner,
      at: new Date(),
      trace,
      policy,
      release: result.release,
      comparison: result.id,
      place: result.place,
      original: {
        code: result.original.code,
        offer: result.original.offer?._id,
        evidence: result.assessment?._id,
      },
      candidates: result.candidates.map((r) => ({
        code: r.code,
        offer: r.offer?._id,
        evidence: r.assessment?._id,
        reason: r.reason,
      })),
    });
}
