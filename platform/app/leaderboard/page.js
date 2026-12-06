"use client";

import { useEffect, useState } from "react";
import { accountFetch, useShopper } from "../account";
import { Header } from "../storefront";

export default function LeaderboardPage() {
  const { userId } = useShopper();
  const [result, setResult] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    accountFetch("/api/v1/leaderboard")
      .then(async (response) => {
        if (!response.ok)
          throw Error("The leaderboard is temporarily unavailable.");
        const board = await response.json();
        if (active) setResult(board);
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      });
    return () => {
      active = false;
    };
  }, [userId]);
  return (
    <>
      <Header />
      <main className="wrap personal-page">
        <h1>Eco-score leaderboard</h1>
        <span className="impact-chip">Simulated scores</span>
        <p>
          Join with a generated alias. Rankings use 100 minus the pack-weighted
          average of the synthetic impact scores in your current basket. Every
          pack in a ranked basket needs a footprint scenario.
        </p>
        <p>
          No names, purchase history, or basket contents are published. You can
          leave at any time by updating your preferences.
        </p>
        <a className="secondary-button" href="/profile">
          Manage participation
        </a>
        {error ? (
          <p role="alert">{error}</p>
        ) : result ? (
          result.ranks.length ? (
            <section>
              <ol className="board-entries">
                {result.ranks.map((row) => (
                  <li key={row.alias}>
                    <span>{row.rank}</span>
                    <strong>
                      {row.alias}
                      {row.you ? " (you)" : ""}
                    </strong>
                    <span>{row.score}/100</span>
                  </li>
                ))}
              </ol>
              <p>
                {result.total} eligible participants
                {result.capped
                  ? " among the 250 most recently updated opt-ins"
                  : ""}
                .
              </p>
            </section>
          ) : (
            <p>There are no eligible participants yet.</p>
          )
        ) : (
          <p>Loading the board…</p>
        )}
      </main>
    </>
  );
}
