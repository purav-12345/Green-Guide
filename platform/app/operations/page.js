"use client";
import { useEffect, useState } from "react";
import { Header } from "../storefront";

function gateSummary(metric) {
  if ("candidate_hits" in metric)
    return `Allowed top-three option in ${metric.candidate_hits}/${metric.cases} cases, compared with ${metric.baseline_hits}/${metric.cases} for the category baseline.`;
  if ("exact" in metric)
    return `${metric.exact}/${metric.cases} known barcodes matched. The unknown-barcode fixture was ${metric.unknownRejected ? "rejected" : "accepted"}.`;
  if ("referenceF1" in metric)
    return `Reference field F1 ${metric.referenceF1.toFixed(2)}. Extracted fields require review.`;
  if ("tasks" in metric)
    return `${metric.passed}/${metric.tasks} authored tasks passed. ${metric.citationHostsChecked || 0} citation hosts checked.`;
  return null;
}

export default function Operations() {
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch("/api/v1/operations", { cache: "no-store" })
        .then((r) => {
          if (!r.ok)
            throw new Error("Service status is temporarily unavailable.");
          return r.json();
        })
        .then((value) => {
          if (!stop) {
            setData(value);
            setError("");
          }
        })
        .catch((e) => {
          if (!stop) setError(e.message);
        });
    load();
    const timer = setInterval(load, 8000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, []);
  return (
    <>
      <Header />
      <main className="operations wrap">
        <h1>Service status</h1>
        <p>
          Catalog coverage, worker health, and the release currently serving
          comparisons.
        </p>
        {error && (
          <p className="inline-status" role="alert">
            {error}
          </p>
        )}
        {data ? (
          <>
            <div className="ops-grid">
              <article>
                <small>Catalog variants</small>
                <strong>{data.variants}</strong>
              </article>
              <article>
                <small>Dated offers</small>
                <strong>{data.offers}</strong>
              </article>
              <article>
                <small>Category assessments</small>
                <strong>{data.assessments}</strong>
              </article>
              <article>
                <small>Completed jobs</small>
                <strong>
                  {data.jobs.find((job) => job._id === "completed")?.count || 0}
                </strong>
              </article>
              <article>
                <small>Dead jobs</small>
                <strong>
                  {data.jobs.find((job) => job._id === "dead")?.count || 0}
                </strong>
              </article>
              <article>
                <small>Oldest pending job</small>
                <strong>
                  {data.oldestJobSeconds === null
                    ? "—"
                    : data.oldestJobSeconds + "s"}
                </strong>
              </article>
            </div>
            <h2>Workers and storage</h2>
            <p>MongoDB collections · {data.objectDriver}</p>
            <h2>Release gates</h2>
            <p>
              {data.active
                ? `Serving release ${data.active.release.slice(0, 12)}`
                : "Serving the category baseline."}
            </p>
            {data.staged && (
              <p>
                {data.staged.mode === "shadow"
                  ? `Shadow coverage: ${data.shadow?.candidateCoverage || 0} of ${data.shadow?.comparisons || 0} lookups`
                  : `Canary: ${data.staged.percent}% of identified shopping sessions`}
              </p>
            )}
            {data.runs.map((run) => (
              <article className="run-card" key={run._id}>
                <h3>
                  {run._id.slice(0, 14)} · {run.status}
                </h3>
                <p>
                  {run.featureSchema} · {run.comparisonPolicy}
                </p>
                <ul>
                  {run.gates.map((gate) => (
                    <li key={gate.name}>
                      {gate.passed ? "Passed" : "Blocked"} · {gate.name}
                      {gate.metric && <small>{gateSummary(gate.metric)}</small>}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
            <p>
              <a href="/api/v1/metrics">
                View HTTP latency counters and histograms →
              </a>
            </p>
          </>
        ) : (
          !error && <p role="status">Loading service status…</p>
        )}
      </main>
    </>
  );
}
