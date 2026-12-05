"use client";

import { useEffect, useState } from "react";
import { Header } from "../storefront";
import { accountFetch, useShopper } from "../account";

const metric = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const dateShort = new Intl.DateTimeFormat("en", {
  weekday: "short",
  timeZone: "UTC",
});

export default function MyImpact() {
  const { userId } = useShopper();
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    accountFetch("/api/v1/personal/dashboard")
      .then(async (response) => {
        if (!response.ok)
          throw Error("The activity dashboard could not be loaded.");
        const result = await response.json();
        if (active) setData(result);
      })
      .catch((reason) => {
        if (active) setError(reason.message);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const highest = Math.max(
    1,
    ...(data?.activity || []).map((item) => item.edits + item.handoffs),
  );
  return (
    <>
      <Header />
      <main className="wrap personal-page">
        <h1>My sustainability activity</h1>
        <a href="/leaderboard">Explore the demo eco-score leaderboard</a>
        <p>
          Review your shopping activity and explore the simulated footprint of
          your current basket.
        </p>
        {error ? (
          <p role="alert">{error}</p>
        ) : data ? (
          <>
            <section aria-labelledby="basket-scenario">
              <h2 id="basket-scenario">Basket footprint scenario</h2>
              <span className="impact-chip">
                Simulated · per planned basket
              </span>
              <div className="goal-grid">
                <article className="source-card">
                  <strong>Climate</strong>
                  <p>
                    {data.basket.coveredPacks
                      ? metric.format(data.basket.carbonGrams / 1000) +
                        " kg CO₂e"
                      : "—"}
                  </p>
                </article>
                <article className="source-card">
                  <strong>Water</strong>
                  <p>
                    {data.basket.coveredPacks
                      ? metric.format(data.basket.waterMl / 1000) + " L"
                      : "—"}
                  </p>
                </article>
                <article className="source-card">
                  <strong>Basket eco-score (demo)</strong>
                  <p>
                    {data.basket.ecoScore === null
                      ? "—"
                      : data.basket.ecoScore + " / 100"}
                  </p>
                </article>
              </div>
              <p>
                {data.basket.coveredPacks} of {data.basket.packs} packs have
                enough information for this scenario. These values describe a
                planned basket and use illustrative inputs.
              </p>
            </section>
            <section aria-labelledby="week-activities">
              <h2 id="week-activities">Activity over the last seven days</h2>
              <p>
                {data.comparisonCount} product comparisons. The bars show basket
                edits and retailer lists, with swaps counted as edits.
              </p>
              <ul className="personal-activity">
                {data.activity.map((item) => (
                  <li key={item.day}>
                    <time dateTime={item.day}>
                      {dateShort.format(new Date(item.day))}
                    </time>
                    <div className="life-track" aria-hidden="true">
                      <span
                        style={{
                          width: `${(100 * (item.edits + item.handoffs)) / highest}%`,
                        }}
                      />
                    </div>
                    <span>
                      {item.edits} edits · {item.swaps} swaps · {item.handoffs}{" "}
                      retailer lists
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : (
          <p role="status">Loading your activity…</p>
        )}
      </main>
    </>
  );
}
