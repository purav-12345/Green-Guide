"use client";
import { useEffect, useState } from "react";
import { Header } from "../storefront";
import { accountFetch, useShopper } from "../account";

async function read(path, options) {
  const response = await accountFetch("/api/v1" + path, options);
  const value = await response.json();
  if (!response.ok)
    throw Error(value.error || "Recommendations are temporarily unavailable.");
  return value;
}

export default function Recommendations() {
  const { userId } = useShopper();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [items, setItems] = useState([]);
  useEffect(() => {
    setItems([]);
    setStatus("");
  }, [userId]);

  async function load() {
    setBusy(true);
    setItems([]);
    setStatus("Finding products…");
    try {
      let job = await read("/jobs/recommend", { method: "POST" });
      for (
        let attempt = 0;
        attempt < 30 && !["completed", "dead"].includes(job.status);
        attempt++
      ) {
        await new Promise((resolve) => setTimeout(resolve, 750));
        job = await read("/jobs/" + job.id);
      }
      if (job.status !== "completed")
        throw Error(
          "The recommendation worker hasn’t finished. Try again shortly.",
        );
      const products = await Promise.all(
        job.result.codes.map((code) =>
          read("/catalog?q=" + code).then((value) => value.products[0]),
        ),
      );
      setItems(products.filter(Boolean));
      setStatus(
        job.result.status === "personalized"
          ? "Recommendations from shared shopping patterns."
          : "Explore these catalog picks while more opt-in history becomes available.",
      );
    } catch (reason) {
      setStatus(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <main className="wrap personal-page">
        <h1>Product recommendations</h1>
        <p>
          Opt in to use your viewed packs, basket additions, and favorites for
          recommendations.
          <a href="/profile"> Manage personalization</a>
        </p>
        <button
          type="button"
          className="primary-button"
          onClick={load}
          disabled={busy}
        >
          Find products for me
        </button>
        <p role="status">{status}</p>
        <section className="goal-grid">
          {items.map((item) => (
            <article className="source-card" key={item.code}>
              <h2>{item.name}</h2>
              <p>
                {item.brand} · {item.quantity}
              </p>
              <a href={`/?product=${item.code}`}>View comparison</a>
            </article>
          ))}
        </section>
      </main>
    </>
  );
}
