# Green Guide storefront platform

The storefront serves a public-data pilot for plant-based drinks. Shoppers can search by barcode or name, compare pack and per-litre prices, request a budget plan, and prepare a retailer list. The comparison screen distinguishes dated price observations, documented labels, and category-level environmental estimates. `/weekly` and `/tools` retain the household, pantry, history, and experimental workflows from the existing Python pilot.

## Service topology

```mermaid
flowchart LR
    Shopper --> Next[Next.js storefront]
    Next --> API[Express API]
    API --> Catalog[Catalog and offers]
    API --> Basket[Basket and handoff]
    API --> Comparison[Matching and comparison]
    API --> Jobs[Durable job records]
    Catalog --> Mongo[(MongoDB replica set)]
    Basket --> Mongo
    Comparison --> Mongo
    Jobs --> Mongo
    Jobs --> Worker[Python worker]
    Worker --> Extract[Photo and document processing]
    Worker --> Optimizer[Basket optimization]
    Worker --> Rank[Candidate generation and evaluation]
    Worker --> Mongo
    Worker --> Objects[(Private object storage)]
    Extract --> Objects
    Rank --> Release[Versioned releases and evaluation artifacts]
    Release --> Objects
    Release --> Comparison
    API -. Compatibility routes .-> Pilot[Existing Flask weekly shop and tools]
```

The in-app diagram is at `/architecture`. `/operations` shows aggregate catalog, queue, and release state. A single-replica MongoDB is suitable for this demonstration. A deployment with real shoppers needs a managed or redundant database, tested restore procedures, upload quotas and retention, and an authorized retailer feed.

| Component | Decision and rationale |
| --- | --- |
| Catalog and offers | Canonical catalog barcode, separate offer and assessment collections, and indexed lexical retrieval. MongoDB already holds relational references and date indexes at this scale. Exact lookup preserves pack identity. A vector channel requires a labeled query benchmark that demonstrates incremental recall. |
| Basket | Bounded embedded lines, revision checks, and idempotent edits. MongoDB transactions write the basket, mutation receipt, and outbox event together. The worker relays by event ID. This handles duplicate delivery and conflicting edits without rebuilding every basket from its event history. |
| Comparison | One Express rules module for eligibility and per-litre prices. Cache inputs include policy, test release, location, constraints, offer IDs, and evidence IDs. The session decision record keeps references to the information shown. Swap, optimizer apply, and handoff reread the latest known offer before acting. |
| Worker | Atomic MongoDB leases, a job ID derived from owner, payload, and pipeline, bounded retries for transient errors, and an operator dead-job view. The queue uses existing infrastructure and lets the Python worker scale separately from HTTP requests. |
| Photo and documents | ZXing exact barcode first, with local OCR and a visual shortlist for review. Text-layer PDFs return source pages. Images return line and bounding-box evidence where available. OCR values cannot publish an offer. |
| Optimizer | Asynchronous CP-SAT models quantity, budget, locked items, and change limits in integer units. Responses distinguish optimal, feasible, validated incumbent fallback, deadline, and infeasibility. The API revalidates a plan as it is applied. |
| Data and release records | Content-addressed snapshots and manifests record SHA-256, code revision, source fixtures, feature schema, search index, comparison policy, and gates. Offer and evidence reads use both observation time (`validAt`) and knowledge time (`knownAt`). Normalized variants are shared with offline candidate generation. Versioned MongoDB candidate lists avoid request-time training and external inference dependencies. |
| Observability | W3C trace context follows HTTP into durable jobs. HTTP histograms, aggregate shopper counters, queue age, dead jobs, release status, and bounded shadow-coverage counts make the demonstration inspectable. Raw uploads and extracted text are excluded from routine telemetry. |

## Run the system

See the [free deployment guide](deploy/README.md) for GitHub Pages, Tailscale, Render, Atlas, and Vercel.

From the repository root, run `docker compose -f platform/compose.yaml up --build`, then visit `http://localhost:3000`. Only Next.js is exposed by the Compose file. The API bootstraps MongoDB indexes, a versioned public catalog, and assessment data. The Python and API containers share a private filesystem volume by default. Deployments can configure `OBJECT_BUCKET`, `AWS_REGION`, and optionally `OBJECT_ENDPOINT` with a private, access-controlled bucket and workload credentials. Use TLS and `GREEN_GUIDE_SECURE_COOKIE=1` outside local development.

The Next.js rewrite destination is fixed at build time using `GREEN_GUIDE_API_URL`. Compose builds it with `http://api:5100`. For native development, start a MongoDB replica set, install `platform/package-lock.json` with `npm ci`, and install `pilot/requirements.txt` plus `platform/worker_requirements.txt`. Run `npm run api` and `npm run dev` from `platform/`, and run `python platform/worker.py` from the repository root. Set `MONGO_URL` and a shared `OBJECT_DIR` if the API and worker use different defaults. For legacy pages, set `LEGACY_PILOT_URL` to the existing pilot app. Set `GREEN_GUIDE_PUBLIC_HOST` when a reverse proxy substitutes the public hostname.

Set `GREEN_GUIDE_OPS_TOKEN` to enable authenticated `POST /api/v1/operator/evaluate`, `POST /api/v1/operator/offers`, and `GET /api/v1/operator/jobs`. Import batches accept a maximum of 300 EUR observations with the variant barcode, source HTTPS URL, location, observed time, and integer cents. The worker validates the whole batch before committing offers and a dataset record. Public operations only expose aggregates. Set `OTEL_LOG_SPANS=1` for console traces or use an OTLP HTTP collector by setting `OTEL_TRACES_EXPORTER=otlp`, `OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf` for Express, and `OTEL_EXPORTER_OTLP_ENDPOINT` for both processes.

## Evaluate and promote

Give the evaluator the deployed Git commit as `GREEN_GUIDE_GIT_REV`. When using Compose, pass it with `docker compose exec -e GREEN_GUIDE_GIT_REV=… worker python platform/worker.py --evaluate`. The evaluator returns a release ID and gates. Run the following commands in the worker environment, replacing `RELEASE_ID` with the returned ID.

```sh
python platform/worker.py --evaluate
python platform/worker.py --promote RELEASE_ID --stage shadow
python platform/worker.py --promote RELEASE_ID --stage canary --percent 10
python platform/worker.py --promote RELEASE_ID --stage active
```

Shadow looks up the candidate feature record without waiting in the shopper request and counts coverage and look-up time. Canary uses a stable bucket for identified shopping sessions. Promotion verifies artifact hashes and schema compatibility, then switches the release pointer transactionally. Re-promoting a compatible prior release rolls the pointer back while current offer and evidence rules still apply. The GitHub Actions workflow runs the build and integration checks on pull requests, on demand, and weekly. The scheduled run uses fixture data and performs no live promotion.

## Interpreting the measurements

| Area | Evaluation scope |
| --- | --- |
| Substitutes | Candidate list and category baseline both found an allowed top-three option on 6 of 6 authored positive cases. This is a parity check. It supplies no evidence of a ranking improvement. |
| Pack identification | Six generated known barcodes resolved exactly, and a generated out-of-catalog barcode was rejected. Visual-only candidates require confirmation. The fixture is too small for production confidence calibration. |
| Document extraction | A generated PDF returned a price with its original page. The frozen price-tag benchmark has field F1 of 0.19. Price and quantity claims remain in review. Scanned-only PDFs need a page image. |
| Green Genie | Fourteen authored intent cases passed, with 37 citation URLs checked for approved hosts. These checks cover parsed constraints and source hosts. They do not measure semantic entailment. Genie remains available on the compatibility route. |
| Optimizer | The existing seeded replay covers 60 synthetic baskets at historical prices. CP-SAT found 44 feasible baskets versus 41 for greedy and matched exhaustive results on all 60 cases. The replay uses the same solver library as the worker. |
| Reliability | Integration covers duplicate writes and jobs, isolated sessions, stale revisions, updated-price reconfirmation, exact pack uploads, PDF evidence, dead jobs, and outbox relay. Run `python platform/tests/run_smoke.py` against a local replica set and `npm test` from `platform/`. |

The fixtures support a reproducible technical demo. Generalization, load capacity, disaster recovery, S3 deployment, and shopper conversion require separate validation. Object storage lifecycle and deletion policies must be configured before accepting shopper uploads in a public deployment.

## Data and image attribution

Catalog and observed prices are bundled public-data subsets from Open Food Facts and Open Prices. Environmental factors come from ADEME’s Agribalyse and describe categories. The package photographs are derived from Open Food Facts images under CC BY-SA, with individual image sources in `public/packs/SOURCES.json`. The homepage hero was generated for this storefront. [Open Food Facts data and image terms](https://world.openfoodfacts.org/data) · [Open Prices](https://prices.openfoodfacts.org/) · [Agribalyse](https://agribalyse.ademe.fr/)

## Sustainability demo and shopper data

The impact bands are generated deterministically for the existing public catalog using the barcode and a model version. The score, per-pack and per-litre carbon and water quantities, and stage shares are simulated. The five lifecycle stages sum to the reported pack total. Agribalyse category evidence appears separately when available. **Show more products** exposes more entries from the existing observed-price catalog. These scenarios are not product life-cycle assessments or evidence of avoided emissions.

The personal dashboard counts recorded application activity, and the eco-score is 100 minus the pack-weighted mean of the simulated impact scores. The public leaderboard is sign-in-only to join, opt-in, pseudonymous, and requires every basket pack to be covered. It ranks planned baskets. The reading room links to editorially selected public reports and guides.

Collaborative filtering is opt-in. The worker fits a bounded confidence-weighted implicit NMF model to the most recent 30 days of consented product views, basket selections, and favorites. Transactions and emitted analytics remain unchanged. Cold-start suggestions use catalog preferences. Withdrawing consent clears recommendation activity and results. The existing same-category substitute ranker is separate.
