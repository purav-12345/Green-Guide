import { fail, hash } from "./settings.mjs";

export async function recordInteraction(db, owner, code, kind) {
  if (!owner) return false;
  const profile = await db
    .collection("shopperProfiles")
    .findOne({ _id: owner, personalization: true });
  if (!profile?.consentVersion) return false;
  const now = new Date();
  const key = hash(
    JSON.stringify([
      owner,
      profile.consentVersion,
      code,
      kind,
      now.toISOString().slice(0, 10),
    ]),
  );
  await db.collection("interactions").updateOne(
    { _id: key },
    {
      $setOnInsert: {
        owner,
        code,
        kind,
        at: now,
        consentVersion: profile.consentVersion,
      },
    },
    { upsert: true },
  );
  return true;
}

export async function favorite(db, owner, code) {
  if (
    typeof code !== "string" ||
    !/^\d{8,14}$/.test(code) ||
    !(await db
      .collection("variants")
      .findOne({ _id: code, listed: true }, { projection: { _id: 1 } }))
  )
    throw fail(400, "Choose a catalog product.");
  if (!(await recordInteraction(db, owner, code, "favorite")))
    throw fail(
      403,
      "Enable personalization in My preferences to record favorites.",
    );
}
