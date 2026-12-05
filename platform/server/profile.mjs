import { fail, token } from "./settings.mjs";

export const goals = ["budget", "impact", "variety", "basics"];
const families = ["oat", "soy", "almond", "rice", "pea", "coconut"];

export async function readProfile(db, owner) {
  const state = await db.collection("shopperProfiles").findOne({ _id: owner });
  return {
    goals: state?.goals || [],
    families: state?.families || [],
    personalization: state?.personalization === true,
    leaderboard: state?.leaderboard === true,
  };
}

export async function updateProfile(db, owner, body) {
  if (
    !body ||
    !Array.isArray(body.goals) ||
    !Array.isArray(body.families) ||
    body.goals.length > goals.length ||
    body.families.length > families.length ||
    body.goals.some((item) => !goals.includes(item)) ||
    body.families.some((item) => !families.includes(item)) ||
    typeof body.personalization !== "boolean" ||
    typeof body.leaderboard !== "boolean"
  )
    throw fail(400, "Review your preference selections.");
  if (body.leaderboard && !owner.startsWith("clerk:"))
    throw fail(403, "Sign in to join the leaderboard.");
  await db.collection("shopperProfiles").updateOne(
    { _id: owner },
    [
      {
        $set: {
          goals: [...new Set(body.goals)],
          families: [...new Set(body.families)],
          personalization: body.personalization,
          consentVersion: body.personalization
            ? { $ifNull: ["$consentVersion", token()] }
            : null,
          leaderboard: body.leaderboard,
          updatedAt: new Date(),
        },
      },
    ],
    { upsert: true },
  );
  if (!body.personalization) {
    await db.collection("interactions").deleteMany({ owner });
    await db.collection("jobs").deleteMany({ owner, type: "recommend" });
  }
  return readProfile(db, owner);
}
