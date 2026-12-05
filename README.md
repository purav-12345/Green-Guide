# Green Guide 🌱

[Portfolio, recorded walkthrough, and benchmark results](https://purav-12345.github.io/Green-Guide/)

**Storefront platform** · [Run the storefront, API, and worker](platform/README.md).

**Public-data pilot** · [Run the historical grocery comparison demo](pilot/README.md).

**AI-assisted sustainable shopping and environmental impact exploration**

*Technovate 2.0 · Team PyCharmers · Hackathon prototype (2024)*

![Python](https://img.shields.io/badge/Python-ML-3776AB?logo=python&logoColor=white) ![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs) ![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white) ![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?logo=mongodb&logoColor=white) ![Flask](https://img.shields.io/badge/Flask-Weekly%20workspace-000000?logo=flask) ![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

Green Guide helps shoppers explore the environmental implications of everyday products. It combines a sustainability-oriented product catalog, lifecycle impact visualization, cart-level footprint analysis, personalized recommendation experiments, and a conversational assistant called **Green Genie**.

## Run the storefront with Docker

The current storefront is on the [`green-guide/storefront-platform` branch](https://github.com/purav-12345/Green-Guide/tree/green-guide/storefront-platform). Install [Docker Desktop](https://docs.docker.com/get-docker/) on Windows or macOS, or Docker Engine with the [Compose plugin](https://docs.docker.com/compose/install/linux/) on Linux. Start Docker, then run these commands in PowerShell or a terminal:

```sh
git clone --branch green-guide/storefront-platform https://github.com/purav-12345/Green-Guide.git
cd Green-Guide
docker compose -f platform/compose.yaml up -d --build
docker compose -f platform/compose.yaml ps -a
```

If you already have the repository, switch to `green-guide/storefront-platform` and pull the latest changes, then run the Compose commands from the repository root. Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and check [API health](http://127.0.0.1:3000/api/v1/health) if the page is still loading. The one-time `mongo-init` container exits with code `0` once MongoDB is ready. The API seeds the bundled catalog automatically. Guest shopping works with Docker alone. Use the [Clerk setup guide](https://github.com/purav-12345/Green-Guide/blob/green-guide/storefront-platform/platform/deploy/README.md#clerk-sign-in) if you want to enable account sign-in.

If port `3000` is in use or reserved, switch to `3001`. In PowerShell, run `$env:GREEN_GUIDE_HTTP_PORT = "3001"` before the `up` command. In Bash or Zsh, run `export GREEN_GUIDE_HTTP_PORT=3001`. Then open [http://127.0.0.1:3001](http://127.0.0.1:3001).

### Storefront technology stack

| Compose service | Technology | Role |
| --- | --- | --- |
| `web` | Next.js and React | Storefront and the entry point for browser requests |
| `api` | Node.js and Express | Catalog, basket, comparison, and job APIs |
| `worker` | Python, Tesseract, OR-Tools, and NumPy | Document and photo processing, basket optimization, and recommendations |
| `legacy` | Flask, Gunicorn, and SQLite | Weekly shopping, pantry, and purchase history |
| `mongo` and `mongo-init` | MongoDB 7 | Database and one-time replica set initialization |
| Containerization | Docker and Docker Compose v2 | Image builds, service networking, startup dependencies, and persistent volumes |

Compose publishes only the storefront port, bound to loopback by default. For startup issues, run `docker compose -f platform/compose.yaml logs --tail=100 web api worker`. Stop the stack with `docker compose -f platform/compose.yaml down`. This keeps the named volumes for MongoDB, weekly workspace data, and private objects. See the [Compose file](https://github.com/purav-12345/Green-Guide/blob/green-guide/storefront-platform/platform/compose.yaml) and [deployment guide](https://github.com/purav-12345/Green-Guide/blob/green-guide/storefront-platform/platform/deploy/README.md) for sharing the app.

The sections below document the original hackathon prototype.

## Why Green Guide?

Price and convenience are easy to compare, but environmental impact is often harder to interpret. Green Guide brings raw materials, manufacturing, transportation, usage, disposal, carbon footprint and water footprint into a single shopping interface. The goal is to make sustainability information understandable at the point of product discovery, rather than treating it as an afterthought.

## Features

| Feature | Implementation |
|---|---|
| Product discovery | Search, category filtering, impact-score filtering and product details |
| Lifecycle exploration | Five-stage impact flow with material and product imagery |
| Sustainability preferences | Onboarding questionnaire and user profile |
| Shopping cart | MongoDB-backed cart with product metadata and quantities |
| Eco-score | Quantity-weighted heuristic using impact, carbon and water values |
| Green Genie | Gemini-powered chat with curated sustainability context |
| Recommendation API | Flask service with NMF collaborative filtering and interaction recording |
| Analytics | Dashboard and leaderboard API; frontend currently uses demonstration values |
| Sustainability news | NewsAPI-powered article browsing |

## System architecture

```mermaid
flowchart LR
    U[Shopper] --> UI[Next.js / React UI]
    UI --> C[Clerk authentication]
    UI -->|REST :5000| API[Express API]
    API --> DB[(MongoDB: products, users, carts)]
    API -->|Chat| G[Gemini model]
    UI --> N[NewsAPI]
    UI --> I[Unsplash image search]
    CSV[Product CSV] -. optional import helper .-> DB
    CLIENT[Independent API client] -->|REST :4000| ML[Flask recommendation service]
    ML <--> J[(Interaction JSON)]
    E[User embeddings CSV] --> ML
    ML --> R[NMF product ranking]
    ML -. future frontend integration .-> UI
```

The solid arrows represent implemented service paths or standalone components. Dashed arrows indicate an optional import helper or planned integration; the current homepage does not invoke the Flask recommendation endpoint.

## User journey

```mermaid
flowchart TD
    A[Landing page] --> B[Clerk sign-in / sign-up]
    B --> C[Onboarding: sustainability preferences]
    C --> D[Browse and filter products]
    D --> E[Inspect lifecycle and footprint details]
    E --> F[Add product to cart]
    F --> G[Review cart and profile eco-score]
    D --> H[Ask Green Genie]
    D --> I[Read sustainability articles]
    G --> J[Explore analytics demo]
```

### Product lifecycle visualization

```mermaid
flowchart LR
    A[Raw materials] --> B[Manufacturing] --> C[Transportation] --> D[Usage] --> E[Disposal]
    A --> F[Reported total impact score]
    B --> F
    C --> F
    D --> F
    E --> F
```

The product modal displays the dataset's existing stage scores and total score. It does not perform an independently validated life-cycle assessment or derive emissions from first principles.

## Recommendation engine

The standalone Flask service uses implicit feedback rather than explicit product labels. Events are weighted by interaction type, transformed using a logarithm and aggregated into a sparse user–product matrix.

```mermaid
flowchart TD
    A[View / add / rate events] --> B[Event weights: 1 / 2 / 3]
    B --> C[Accumulate interaction weights]
    C --> D[Log-scaled interaction scores]
    D --> E[Aggregate by user and product]
    E --> F[Sparse user-product matrix]
    F --> G[NMF: 20 latent factors]
    G --> H[User vector × product factors]
    H --> I[Rank predicted scores]
    I --> J[Top 10 product IDs]
```

For accumulated event weight \(s\), the recorded score is `log(1 + s) / log(251)`. The NMF model uses 20 components, random initialization, seed 42 and a maximum of 500 iterations. It refits on each recommendation request; unknown users receive an empty result. Previously interacted-with products are not explicitly excluded.

The source also contains cosine-similarity helpers with a threshold of 0.7 and interaction-type grouping. These are not called by the exposed NMF recommendation route. The Express signup handler currently generates random 10-dimensional placeholder embeddings, not trained preference embeddings.

## Environmental scoring

The profile page uses a demonstration eco-score heuristic for each cart item:

```text
item_score = 0.50 × (100 − total_impact_score)
           + 0.30 × (100 − carbon_footprint)
           + 0.20 × (100 − water_footprint)
cart_eco_score = Σ quantity × item_score
```

| Factor | Weight |
|---|---:|
| Total impact | 50% |
| Carbon footprint | 30% |
| Water footprint | 20% |

The dashboard API separately sums carbon footprint, water footprint and impact score by item quantity. The eco-score mixes differently scaled quantities and increases with quantity; it is a prototype heuristic, not a scientifically normalized sustainability rating. No avoided-emissions claims are made.

## Data overview

| File | Contents |
|---|---|
| `backend/products_data_final.csv` | 540 rows, 15 columns, 13 product categories |
| `augmented-eco-friendly-products-with-pric.csv` | 550 rows, 14 columns |
| `flask/user_embeddings.csv` | 200 rows, 8 columns (ID plus 7 features) |
| `flask/interactions.json` | Interaction records grouped under 54 search terms |
| `output.json` | JSON Lines export generated by `convert.py` |

![Product catalog category distribution](docs/catalog-distribution.svg)

*Counts calculated directly from the backend CSV; these are dataset records, not live users or transactions. The two catalog CSVs use different score scales and should not be combined without reconciliation. Dataset provenance and validation are not documented in the supplied repository.*

## Original prototype technology stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, React 19 RC, TypeScript, Tailwind CSS, Radix UI, shadcn/ui-style components, Framer Motion |
| Visualization | Recharts, Chart.js dependencies, custom lifecycle flow component |
| Backend | Node.js, Express, Mongoose, MongoDB |
| ML | Flask, pandas, NumPy, SciPy, scikit-learn, NMF, cosine similarity |
| External services | Clerk, Google Gemini, NewsAPI, Unsplash |

## Repository structure

```text
.
├── README.md
├── docs/
│   └── catalog-distribution.svg
├── backend/
│   ├── models/            # Product, User, Cart schemas
│   ├── products_data_final.csv
│   ├── package.json
│   └── server.js          # REST endpoints and chat integration
├── flask/
│   ├── main.py            # Recommendation and interaction endpoints
│   ├── interactions.json
│   └── user_embeddings.csv
├── frontend/
│   ├── app/               # Landing, home, products, cart, profile,
│   │                      # onboarding, analytics, blogs, chatbot
│   ├── components/        # Product modal, lifecycle chart, UI components
│   ├── public/            # Existing brand and image assets
│   └── package.json
├── augmented-eco-friendly-products-with-pric.csv
├── convert.py
└── output.json
```

## Original prototype setup

> **Important:** Before making this repository public or running it, rotate the embedded MongoDB credential and third-party keys, remove them from source and Git history, and configure your own services. The uploaded prototype is not ready for production deployment.

Prerequisites: Node.js 20+, npm, Python 3, a MongoDB instance, and your own Clerk and external API credentials. The commands below are a source-based setup guide, not a tested deployment.

### 1. Express backend

From the repository root:

```bash
cd backend
npm ci
```

Replace the hardcoded MongoDB connection string in `server.js` with `process.env.MONGODB_URI`. Create a local, ignored `backend/.env`:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/green-guide
GEMINI_API_KEY=your_key_here
```

```bash
node server.js
```

API listens on `http://localhost:5000`. The CSV import helper exists but is not invoked automatically. Seed an empty development database explicitly by adapting that helper into a one-off script; it closes the database connection on completion. Do not run it against existing production data. The historical Gemini model identifier may need updating to one available to your account.

### 2. Next.js frontend

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
```

Create an ignored `frontend/.env.local`:

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_publishable_key
CLERK_SECRET_KEY=your_secret_key
```

Remove the embedded NewsAPI and Unsplash keys; preferably proxy these services through server-side endpoints. Configure Clerk for your local application. The frontend currently references the Express server on localhost:5000.

```bash
npm run dev
```

Open `http://localhost:3000`. The original dependency lockfile uses a React 19 release candidate; if installation fails, inspect peer dependency compatibility rather than blindly upgrading packages.

### 3. Flask recommendation service (optional standalone service)

In a third terminal, from the repository root:

```bash
cd flask
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install flask flask-cors pandas numpy scipy scikit-learn
python main.py
```

API listens on `http://localhost:4000`. No requirements file is included in the original archive. The service reads and writes files relative to its working directory; keep it in `flask/` when launching it.

## API reference

### Express (`:5000`)

| Method | Endpoint | Purpose |
|---|---|---|
| GET / POST | `/api/products` | List / create products |
| GET | `/api/products/:product_id` | Product details |
| POST | `/api/signup` | Create user from onboarding |
| POST | `/api/submit` | Alternate onboarding handler |
| GET | `/api/user-profile/:fullName` | Retrieve profile by name |
| PUT | `/api/user/:userId/eco-score` | Update eco-score |
| GET | `/api/user/cart/:userId` | Retrieve user's cart |
| POST | `/api/user/cart/:fullName` | Add cart item |
| GET | `/api/cart/:cartId` | Retrieve cart |
| GET | `/api/dashboard/:userId` | Cart and category impact summary |
| GET | `/api/leaderboard` | Top five users by eco-score |
| POST | `/chat` | Send message to Gemini |

There is also a second GET handler at `/api/cart/:userId` with the same route pattern as `/api/cart/:cartId`; resolve this collision before relying on both. A destructive maintenance endpoint exists at `/api/products/delete-zero-carbon`; remove or restrict it before deployment.

### Flask (`:4000`)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/recommendations/<user_id>` | Return top 10 product IDs for a known user |
| POST | `/api/interaction` | Record a view, add or rate event |

Example (use a disposable copy of the interaction dataset):

```bash
curl -X POST http://localhost:4000/api/interaction \
  -H 'Content-Type: application/json' \
  -d '{"user_id":"demo-user","product_id":"GEEAR858","type":"view","search_term":"bamboo toothbrush"}'

curl http://localhost:4000/api/recommendations/demo-user
```

## Project context

Developed as a Technovate 2.0 hackathon prototype by Team PyCharmers. The project demonstrates full-stack engineering, data-driven product exploration, recommendation-system experimentation and applied generative AI for sustainability. No benchmark accuracy, verified carbon savings, production deployment or active-user metrics are claimed.
