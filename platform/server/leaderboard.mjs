import { basketScenario } from "./personal.mjs";
import { hash } from "./settings.mjs";

export async function leaderboard(db, owner) {
  const optedIn = await db
    .collection("shopperProfiles")
    .find({ leaderboard: true, _id: /^clerk:/ }, { projection: { _id: 1 } })
    .sort({ updatedAt: -1, _id: 1 })
    .limit(250)
    .toArray();
  const baskets = await db
    .collection("baskets")
    .find({ _id: { $in: optedIn.map((row) => row._id) } })
    .toArray();
  const scores = baskets
    .flatMap((row) => {
      const scenario = basketScenario(row.lines);
      return scenario.packs > 0 && scenario.coveredPacks === scenario.packs
        ? [
            {
              owner: row._id,
              alias: "Shopper " + hash(row._id).slice(0, 8),
              score: scenario.ecoScore,
            },
          ]
        : [];
    })
    .sort((a, b) => b.score - a.score || a.alias.localeCompare(b.alias));
  return {
    total: scores.length,
    capped: optedIn.length === 250,
    evidence: "synthetic",
    ranks: scores.slice(0, 25).map((row, index) => ({
      rank: index + 1,
      alias: row.alias,
      score: row.score,
      you: row.owner === owner,
    })),
  };
}
