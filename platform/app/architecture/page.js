import { Header } from "../storefront";

const nodes = [
  ["Shopper", 18, 62, 100],
  ["Next.js", 150, 62, 112],
  ["Express API", 295, 62, 131],
  ["Catalog and offers", 478, 28, 168],
  ["Basket and handoff", 750, 98, 170],
  ["Matching and comparison", 920, 159, 199],
  ["Durable job records", 473, 254, 168],
  ["Python worker", 673, 254, 135],
  ["Photo and document processing", 855, 247, 210],
  ["Candidate generation and evaluation", 855, 329, 241],
  ["Versioned release artifacts", 1108, 329, 200],
  ["Basket optimization", 855, 407, 172],
  ["Private object storage", 855, 486, 180],
  ["MongoDB", 1189, 143, 119],
];
const arrows = [
  "M118 82 H150",
  "M262 82 H295",
  "M426 72 H450 V48 H478",
  "M646 48 H1248 V143",
  "M426 82 H458 V118 H750",
  "M920 118 H1210 V143",
  "M426 96 H450 V179 H920",
  "M1119 179 H1189",
  "M426 105 H454 V274 H473",
  "M641 274 H673",
  "M808 264 H855",
  "M808 275 H826 V349 H855",
  "M1096 349 H1108",
  "M1205 329 V208 H1020 V199",
  "M808 286 H818 V427 H855",
  "M808 294 H813 V506 H855",
  "M747 294 V545 H1264 V183",
];
export default function Architecture() {
  return (
    <>
      <Header />
      <main className="architecture wrap">
        <h1>How Green Guide works</h1>
        <p>
          Shopper requests pass through a Next.js storefront and a modular
          Express API. Longer work moves to a separate Python worker, with
          MongoDB recording jobs, basket revisions, offers, and release state.
        </p>
        <figure className="diagram">
          <svg
            viewBox="0 0 1326 563"
            role="img"
            aria-labelledby="mapTitle mapDescription"
          >
            <title id="mapTitle">Green Guide architecture</title>
            <desc id="mapDescription">
              Next.js routes shoppers to Express. Express reads MongoDB for
              offers, comparison and basket operations, and queues durable tasks
              for the Python worker. The worker handles photo and document
              processing, basket optimization and model evaluation, stores
              immutable private artifacts, and publishes candidate data used by
              Express.
            </desc>
            <defs>
              <marker
                id="arrow"
                markerWidth="7"
                markerHeight="7"
                refX="6"
                refY="3.5"
                orient="auto"
              >
                <polyline points="0,0 6,3.5 0,7" fill="none" stroke="#5e8069" />
              </marker>
            </defs>
            {arrows.map((path) => (
              <path key={path} d={path} markerEnd="url(#arrow)" />
            ))}
            {nodes.map(([name, x, y, w]) => (
              <g key={name}>
                <rect x={x} y={y} width={w} height="40" rx="9" />
                <text x={x + w / 2} y={y + 25} textAnchor="middle">
                  {name}
                </text>
              </g>
            ))}
          </svg>
        </figure>
        <div className="architecture-notes">
          <article>
            <h3>One comparison policy</h3>
            <p>
              Indexed search leads to a server-side comparison by beverage
              family and pack volume. Cache keys include evidence and offer
              versions.
            </p>
          </article>
          <article>
            <h3>Retries and revisions</h3>
            <p>
              Basket edits and outbox events commit together. Revision checks
              reject competing edits, and idempotency keys make retries safe.
            </p>
          </article>
          <article>
            <h3>Independent worker</h3>
            <p>
              Leased jobs handle image processing, evaluations, and budget
              plans. Failed leases can be reclaimed without losing their
              records.
            </p>
          </article>
          <article>
            <h3>Versioned releases</h3>
            <p>
              Candidate features, evaluation records, source snapshots, and
              promotion gates are stored with content checksums.
            </p>
          </article>
          <article>
            <h3>Evidence before claims</h3>
            <p>
              Shopper-visible impact figures are category estimates. OCR and
              visually similar packs stay in review.
            </p>
          </article>
          <article>
            <h3>Service status</h3>
            <p>
              Review queue depth, dataset counts, telemetry, and release gates.{" "}
              <a href="/operations">
                <strong>Open operations →</strong>
              </a>
            </p>
          </article>
        </div>
      </main>
    </>
  );
}
