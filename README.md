# Green Guide

Green Guide helps shoppers compare packs, find suitable swaps, and build a grocery list within budget. The project combines a working shopping app with benchmarked product identification, basket optimization, and recommendation models. It began at Technovate 2.0 with Team PyCharmers.

**[Live storefront](https://project-on9mt.vercel.app/) · [Watch the end-to-end demo](https://purav-12345.github.io/Green-Guide/#walkthrough) · [Portfolio case study](https://purav-12345.github.io/Green-Guide/) · [Backend health](https://desktop-d48rbk0.tailcae9da.ts.net/api/v1/health)**

[![Green Guide storefront. Select to watch the end-to-end demo.](platform/portfolio/storefront.webp)](https://purav-12345.github.io/Green-Guide/#walkthrough)

The interactive storefront and [full-stack Tailscale demo](https://desktop-d48rbk0.tailcae9da.ts.net/) use the Docker backend on a Windows PC. The portfolio and video can be viewed while that backend is offline.

## What the app does

| Workflow | What a shopper can do |
| --- | --- |
| **Discover and compare** | Browse as a guest, search by name or barcode, filter by category and demo impact, and compare dated prices per pack and per litre. View the five-stage pack lifecycle and switch between simulated climate and water scenarios. |
| **Scan products and review evidence** | Resolve an exact barcode or review photo matches. Run a sample scan or extract fields from labels and PDFs. The tools also support receipt-to-basket matching and catalog review. |
| **Build a basket** | Add or lock items, compare substitutes, apply a budget-constrained plan, and prepare a retailer handoff with source links. |
| **Plan a household shop** | Share comparisons, invite a collaborator, approve swaps, check the pantry and shelf, set price watches, review private purchase history, and suggest repeat items. |
| **Personalize and learn** | Set shopping preferences, sign in with Clerk, opt in to recommendations or the pseudonymous leaderboard, inspect personal activity, and browse sustainability resources. Green Genie answers supported questions using catalog evidence. |

The pilot uses **119 catalog variants and 167 historical French price observations** from Open Food Facts and Open Prices. **Product-level impact scores, carbon and water scenarios, and leaderboard values are simulated.** Where available, sourced Agribalyse category estimates are shown separately.

## Benchmark results

| Evaluation | Measured result |
| --- | --- |
| **Product photo retrieval** | Combining OCR with image features returned a correct top-three result on **12/17** public images, versus **8/17** with OCR alone, in a six-variant gallery. [Report](pilot/reports/photo.json) |
| **Basket optimization** | OR-Tools CP-SAT found **44/60 feasible plans**, versus **41/60** for greedy. It matched exhaustive search on **60/60** simulated baskets with zero constraint violations. [Report](pilot/reports/optimizer.json) |
| **Repeat-item prediction** | Gradient boosting achieved **51.97% Recall@10**, versus **50.75%** for the frequency baseline and **33.79%** for repeat-last, on **193 eligible held-out Instacart households**. [Report](pilot/reports/weekly_models.json) |
| **Constraint-aware substitutes** | An acceptable top-three option appeared in **6/6** eligible authored cases, versus **2/6** with price-only sorting. Across eight scenarios, there were **zero out-of-policy results**. [Report](pilot/reports/substitutes.json) |
| **Price-tag OCR** | Strict extraction recovered **2/19** exact values (**0.19 field F1**); including review candidates recovered **4/19**. Uncertain outputs go to review. [Report](pilot/reports/evidence.json) |

These results describe the documented benchmark datasets and fixtures. See [evaluation methods](pilot/reports/README.md) and the [weekly-workspace evaluation](pilot/reports/weekly.md).

## Architecture and technology stack

```mermaid
flowchart LR
    Shopper --> Web["Next.js / React · Vercel"]
    Web --> API["Express / Node.js"]
    Web -. optional sign-in .-> Clerk
    API --> Mongo[("MongoDB replica set")]
    API --> Jobs["Durable job records"]
    Jobs --> Worker["Python worker"]
    Worker --> Mongo
    Worker --> Objects[("Private objects and versioned artifacts")]
    API --> Weekly["Flask / Gunicorn · weekly shop"]
    Weekly --> SQLite[("SQLite")]
```

| Layer | Technology and responsibilities |
| --- | --- |
| **Web and authentication** | Next.js, React, and Clerk. Vercel forwards same-origin app requests to the backend. |
| **API and storage** | Express and MongoDB. Basket edits use revision checks and idempotency keys. Flask and SQLite support the household workflow. |
| **Applied ML and optimization** | ZXing, Tesseract, image feature retrieval, scikit-learn gradient boosting, NumPy implicit-feedback NMF, and OR-Tools CP-SAT. |
| **Jobs and releases** | Python leases durable MongoDB jobs. Candidate artifacts have versioned manifests and support shadow, canary, and active releases. |
| **Delivery and observability** | Docker Compose, Tailscale Funnel, GitHub Actions, Prometheus metrics, and OpenTelemetry tracing. The hosted Docker profile is smoke-tested with a **512 MB memory limit and 0.1 CPU cap**. [CI run](https://github.com/purav-12345/Green-Guide/actions/runs/47620579497) |

## Run locally with Docker

Start Docker Desktop or Docker Engine with Compose, then run:

```sh
git clone https://github.com/purav-12345/Green-Guide.git
cd Green-Guide
docker compose -f platform/compose.yaml up -d --build
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Compose starts Next.js, Express, the Python worker, Flask, and MongoDB. It seeds the public-data catalog automatically. Guest mode works without third-party keys. If port 3000 is reserved, set `GREEN_GUIDE_HTTP_PORT=3001` before starting Compose. Stop with `docker compose -f platform/compose.yaml down` to keep the named data volumes.

[Platform internals](platform/README.md) · [Deployment and Clerk setup](platform/deploy/README.md) · [Original hackathon prototype](docs/hackathon-prototype.md)
