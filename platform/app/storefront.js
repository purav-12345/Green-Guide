"use client";

import { AccountButton, accountFetch, useShopper } from "./account";
import LifecycleChart from "./lifecycle";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  ChevronRight,
  ClipboardList,
  GitCompare,
  Leaf,
  Lock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import packs from "../public/packs/SOURCES.json";

const categories = [
  ["", "All products"],
  ["oat", "Oat"],
  ["almond", "Almond"],
  ["soy", "Soy"],
  ["rice", "Rice"],
  ["plant", "Other drinks"],
];
const prettyFamily = {
  oat: "Oat drink",
  almond: "Almond drink",
  soy: "Soy drink",
  rice: "Rice drink",
  pea: "Pea drink",
  coconut: "Coconut drink",
  plant: "Plant-based drink",
};
const names = (value) => String(value || "").replace(/\\'/g, "'");
const euro = (value) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(
    value / 100,
  );
const date = (value) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
const initial = { lines: [], revision: 0, total: 0 };
const spotlight = [
  "3229820792132",
  "3564707117203",
  "3564707105590",
  "3229820804217",
];

async function api(path, options) {
  const response = await accountFetch("/api/v1" + path, options);
  const data = await response.json().catch(() => null);
  if (response.status >= 500 && !data)
    throw new Error(
      "The demo backend may be waking up. Wait a moment, then reload.",
    );
  if (!data) throw new Error("The service returned an unexpected response.");
  if (!response.ok) throw new Error(data.error || "Request could not finish.");
  return data;
}
const send = (path, data, headers = {}) =>
  api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(data),
  });
export function Logo() {
  return (
    <a className="logo" href="/" aria-label="Green Guide home">
      <span className="logo-mark">
        <Leaf size={18} strokeWidth={2.2} />
      </span>
      Green Guide<span className="logo-dot">.</span>
    </a>
  );
}
export function Header({ basket, onBasket }) {
  return (
    <header className="site-header">
      <div className="wrap navigation">
        <Logo />
        <nav className="primary" aria-label="Primary">
          <a href="/#discover">Explore</a>
          <a href="/weekly">Weekly shop</a>
          <details className="shop-menu">
            <summary>Explore more</summary>
            <div>
              <a href="/profile">My preferences</a>
              <a href="/my-impact">My impact</a>
              <a href="/leaderboard">Leaderboard</a>
              <a href="/news">Reading room</a>
              <a href="/architecture">How it works</a>
            </div>
          </details>
          <AccountButton />
        </nav>
        {onBasket ? (
          <button type="button" className="basket-button" onClick={onBasket}>
            <ShoppingBag size={18} />
            <span>My list</span>
            <b>{basket}</b>
          </button>
        ) : (
          <a className="basket-button" href="/#discover">
            <ShoppingBag size={18} />
            Explore
          </a>
        )}
      </div>
    </header>
  );
}
function Pack({ product }) {
  const picture = packs[product.code]
    ? "/packs/" + product.code + ".webp"
    : null;
  return picture ? (
    <img src={picture} alt={names(product.name)} loading="lazy" />
  ) : (
    <div className="pack-placeholder">
      <ShoppingBag strokeWidth={1.2} size={32} />
      <span>Pack photo unavailable</span>
    </div>
  );
}
function ProductCard({ product, onCompare, onAdd, busy }) {
  return (
    <article className="product-card">
      <button
        className={`product-visual visual-${product.family}`}
        onClick={() => onCompare(product.code)}
        aria-label={"Compare " + names(product.name)}
      >
        <span className="type-label">
          {prettyFamily[product.family] || "Grocery"}
        </span>
        <Pack product={product} />
        <span className="image-link">
          <ArrowUpRight size={17} />
        </span>
      </button>
      <div className="product-content">
        <p className="product-brand">{product.brand || "Grocery catalog"}</p>
        <h3>{names(product.name)}</h3>
        <p className="product-size">{product.quantity || "Size not stated"}</p>
        {product.impact && (
          <p className="impact-chip">
            Demo impact · {product.impact.score}/100
          </p>
        )}
        <div className="product-price">
          {product.offer ? (
            <>
              <strong>{euro(product.offer.cents)}</strong>
              {product.pricePerL !== null && (
                <span>{euro(product.pricePerL)} / L</span>
              )}
            </>
          ) : (
            <span>No price observation</span>
          )}
          <button
            className="add-button"
            type="button"
            disabled={!product.offer || busy}
            aria-label={"Add " + names(product.name) + " to list"}
            onClick={() => onAdd(product)}
          >
            <Plus size={21} />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function Storefront() {
  const { userId } = useShopper();
  const [catalog, setCatalog] = useState([]),
    [family, setFamily] = useState(""),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [loading, setLoading] = useState(true),
    [ready, setReady] = useState(false),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [basket, setBasket] = useState(initial),
    [drawer, setDrawer] = useState(null),
    [comparison, setComparison] = useState(null),
    [budget, setBudget] = useState("15"),
    [job, setJob] = useState(null),
    [handoff, setHandoff] = useState(null),
    [uploadMode, setUploadMode] = useState("photo"),
    [capabilities, setCapabilities] = useState(null),
    [impact, setImpact] = useState(""),
    [showMore, setShowMore] = useState(false);
  const dialog = useRef(null),
    active = useRef(true),
    polling = useRef(0),
    mutation = useRef(false);

  useEffect(() => {
    active.current = true;
    api("/basket")
      .then((result) => {
        if (active.current) {
          setBasket(result);
          setReady(true);
        }
      })
      .catch((error) => {
        if (active.current) setNotice(error.message);
      });
    return () => {
      active.current = false;
      polling.current++;
    };
  }, [userId]);
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("product");
    if (code && /^\d{8,14}$/.test(code)) void compare(code);
  }, []);
  useEffect(() => {
    let expired = false;
    setLoading(true);
    const params = new URLSearchParams({
      limit: "48",
      q: search,
      family,
      impact,
    });
    api("/catalog?" + params)
      .then((data) => {
        if (!expired) setCatalog(data.products);
      })
      .catch((error) => {
        if (!expired) {
          setCatalog([]);
          setNotice(error.message);
        }
      })
      .finally(() => {
        if (!expired) setLoading(false);
      });
    return () => {
      expired = true;
    };
  }, [search, family, impact]);
  useEffect(() => {
    if (drawer && !dialog.current?.open) dialog.current?.showModal();
    if (!drawer && dialog.current?.open) dialog.current.close();
  }, [drawer]);
  function close() {
    polling.current++;
    setDrawer(null);
    setJob(null);
  }
  function show(kind) {
    polling.current++;
    setNotice("");
    setJob(null);
    setHandoff(null);
    setDrawer(kind);
  }
  async function compare(code) {
    show("compare");
    const run = polling.current;
    setComparison(null);
    try {
      const result = await api("/compare/" + code);
      if (run === polling.current) setComparison(result);
    } catch (error) {
      if (run === polling.current) setNotice(error.message);
    }
  }
  async function mutate(value) {
    if (mutation.current) return false;
    mutation.current = true;
    setBusy(true);
    setNotice("");
    try {
      const next = await send(
        "/basket",
        { revision: basket.revision, ...value },
        { "Idempotency-Key": crypto.randomUUID() },
      );
      setBasket(next);
      setHandoff(null);
      return true;
    } catch (error) {
      setNotice(error.message);
      try {
        setBasket(await api("/basket"));
      } catch {}
      return false;
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function add(product) {
    const prior = basket.lines.find((line) => line.code === product.code);
    if (
      await mutate({
        action: "set",
        code: product.code,
        packs: (prior?.packs || 0) + 1,
        offerId: product.offer._id,
      })
    )
      setNotice(names(product.name) + " added to your list.");
  }
  async function waitFor(start) {
    const run = ++polling.current;
    let status = start;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (run !== polling.current) return;
      setJob(status);
      if (["completed", "dead"].includes(status.status)) return;
      await new Promise((resolve) => setTimeout(resolve, 750));
      if (run !== polling.current) return;
      status = await api("/jobs/" + start.id);
    }
    if (run === polling.current)
      setNotice("Still processing. Try again to check the same job.");
  }
  async function compute() {
    const cents = Math.round(Number(budget) * 100);
    if (!Number.isFinite(cents) || cents < 0 || budget === "") {
      setNotice("Enter a budget in euros.");
      return;
    }
    setNotice("");
    setHandoff(null);
    try {
      await waitFor(
        await send("/jobs/optimize", {
          revision: basket.revision,
          budget: cents,
        }),
      );
    } catch (error) {
      setNotice(error.message);
    }
  }
  async function files(event) {
    const file = event.target.files[0];
    if (!file) return;
    setNotice("");
    try {
      await waitFor(
        await api("/jobs/" + uploadMode, {
          method: "POST",
          headers: { "Content-Type": file.type },
          body: file,
        }),
      );
    } catch (error) {
      setNotice(error.message);
    }
  }
  async function loadSamples() {
    if (capabilities) return;
    try {
      setCapabilities(await api("/capabilities"));
    } catch (error) {
      setNotice(error.message);
    }
  }
  async function runSample() {
    setNotice("");
    try {
      await waitFor(await send("/jobs/sample/" + uploadMode, {}));
    } catch (error) {
      setNotice(error.message);
    }
  }
  async function makeList() {
    try {
      setHandoff(await send("/basket/handoff", { revision: basket.revision }));
      setNotice("");
    } catch (error) {
      setNotice(error.message);
    }
  }
  const products = (
    !search && !family && !impact
      ? [...catalog].sort((a, b) => {
          const index = (p) =>
            spotlight.includes(p.code)
              ? spotlight.indexOf(p.code)
              : spotlight.length;
          return index(a) - index(b);
        })
      : catalog
  ).slice(0, !search && !family && !impact ? (showMore ? 24 : 8) : 20);
  return (
    <>
      <Header basket={basket.lines.length} onBasket={() => show("basket")} />
      <main>
        <section className="hero wrap">
          <div className="hero-copy">
            <div className="small-context">
              <span /> A smarter weekly shop
            </div>
            <h1>
              Good food.
              <br />
              <em>Better choices.</em>
            </h1>
            <p>
              Find everyday alternatives, compare real grocery prices, and build
              a list that fits the way you shop.
            </p>
            <div className="hero-actions">
              <a className="primary-button" href="#discover">
                Explore groceries <ArrowRight size={18} />
              </a>
              <a className="secondary-button" href="/weekly">
                Plan my week <ArrowUpRight size={17} />
              </a>
            </div>
            <a className="hero-preferences" href="/profile">
              Set your shopping preferences <ArrowRight size={15} />
            </a>
          </div>
          <div className="hero-image">
            <img
              src="/market-hero.webp"
              alt="A reusable shopping bag of leafy greens, lemons, bread and groceries"
            />
            <a
              href="#discover"
              className="image-scroll"
              aria-label="Scroll to groceries"
            >
              <ArrowDown size={19} />
            </a>
          </div>
        </section>
        <div className="benefits wrap">
          <a href="#discover">
            <span>
              <GitCompare size={21} />
            </span>
            <div>
              <strong>Compare like for like</strong>
              <small>See price per litre alongside pack price</small>
            </div>
          </a>
          <button onClick={() => show("basket")}>
            <span>
              <Wallet size={21} />
            </span>
            <div>
              <strong>Stay within budget</strong>
              <small>Plan swaps around what you can spend</small>
            </div>
          </button>
          <a href="/weekly">
            <span>
              <ClipboardList size={21} />
            </span>
            <div>
              <strong>Plan together</strong>
              <small>One list for your household and pantry</small>
            </div>
          </a>
        </div>
        <section className="discover wrap" id="discover">
          <div className="section-heading">
            <div>
              <h2>Explore the catalog</h2>
              <p>Find an everyday staple or compare a different pack.</p>
            </div>
            <span className="data-note">
              France · Historical price observations
            </span>
          </div>
          <div className="search-row">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(query.trim());
              }}
            >
              <Search size={21} />
              <input
                aria-label="Search products"
                placeholder="Search by product, brand, or barcode"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch("");
                    setQuery("");
                  }}
                >
                  <X size={18} />
                </button>
              )}
              <button type="submit" className="search-submit">
                Search
              </button>
            </form>
            <button
              className="secondary-button camera-button"
              onClick={() => {
                show("upload");
                void loadSamples();
              }}
            >
              <Camera size={19} /> Scan a pack
            </button>
          </div>
          <div className="listing-controls">
            <div className="filters" aria-label="Categories">
              <SlidersHorizontal size={17} />
              {categories.map(([value, name]) => (
                <button
                  type="button"
                  aria-pressed={family === value}
                  key={name}
                  onClick={() => setFamily(value)}
                >
                  {name}
                </button>
              ))}
            </div>
            {!loading && (
              <span className="results-count">
                {products.length}{" "}
                {products.length === 1 ? "product" : "products"}
              </span>
            )}
          </div>
          <div className="impact-controls">
            <label>
              Environmental impact (demo){" "}
              <select
                value={impact}
                onChange={(event) => setImpact(event.target.value)}
              >
                <option value="">Any score</option>
                <option value="lower">Lower (15–39)</option>
                <option value="moderate">Moderate (40–64)</option>
                <option value="higher">Higher (65–90)</option>
              </select>
            </label>
            <small>
              Simulated scores for exploring the filter. Lower means less impact
              in the demo.
            </small>
          </div>
          {!drawer && notice && (
            <p className="inline-status" role="status">
              {notice}
            </p>
          )}
          <div className="product-grid" aria-busy={loading}>
            {loading
              ? [0, 1, 2, 3].map((i) => <div className="skeleton" key={i} />)
              : products.map((product) => (
                  <ProductCard
                    key={product.code}
                    product={product}
                    onCompare={compare}
                    onAdd={add}
                    busy={busy || !ready}
                  />
                ))}
          </div>
          {!loading && !family && !search && !impact && catalog.length > 8 && (
            <button
              className="secondary-button catalog-more"
              onClick={() => setShowMore((value) => !value)}
            >
              {showMore ? "Show fewer products" : "Show more products"}
            </button>
          )}
          {!loading && !products.length && (
            <div className="empty">
              <Search size={28} />
              <h3>No groceries found</h3>
              <p>Try another term or clear the category filter.</p>
              <button
                className="secondary-button"
                onClick={() => {
                  setFamily("");
                  setQuery("");
                  setSearch("");
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </section>
        <section className="weekly-callout wrap">
          <div>
            <h2>Make next week easier.</h2>
            <p>
              Save staples, share your list, and use what you already have at
              home.
            </p>
          </div>
          <a className="primary-button" href="/weekly">
            Open weekly shop <ArrowRight size={18} />
          </a>
        </section>
      </main>
      <footer className="site-footer">
        <div className="wrap footer-flex">
          <Logo />
          <div>
            <details className="shop-menu">
              <summary>Explore more</summary>
              <div>
                <a href="/profile">My preferences</a>
                <a href="/my-impact">My impact</a>
                <a href="/leaderboard">Leaderboard</a>
                <a href="/news">Reading room</a>
                <a href="/architecture">How it works</a>
              </div>
            </details>
            <AccountButton />
            <a href="/operations">Service status</a>
            <a
              href="https://openfoodfacts.github.io/open-prices/guides/data/"
              target="_blank"
              rel="noreferrer"
            >
              Price sources <ArrowUpRight size={13} />
            </a>
          </div>
        </div>
      </footer>
      <dialog
        ref={dialog}
        className="drawer"
        onCancel={close}
        onClick={(event) => {
          if (event.target === dialog.current) close();
        }}
      >
        <header className="drawer-header">
          <h2>
            {drawer === "compare"
              ? "Compare groceries"
              : drawer === "basket"
                ? "My shopping list"
                : "Identify a product"}
          </h2>
          <button
            className="icon-button"
            aria-label="Close panel"
            onClick={close}
          >
            <X size={23} />
          </button>
        </header>
        <div className="drawer-body">
          {notice && (
            <p className="inline-status" role="status">
              {notice}
            </p>
          )}
          {drawer === "compare" &&
            (comparison ? (
              <>
                <p className="subtle">
                  Observed at the same location · prices may have changed
                </p>
                <CompareLine
                  item={comparison.original}
                  onAdd={add}
                  busy={busy || !ready}
                />
                <button
                  type="button"
                  className="secondary-button"
                  onClick={async () => {
                    try {
                      await send("/interactions/favorite", {
                        code: comparison.original.code,
                      });
                      setNotice("Favorite saved for recommendations.");
                    } catch (error) {
                      setNotice(error.message);
                    }
                  }}
                >
                  Save as favorite
                </button>
                <ProductFootprint footprint={comparison.original.footprint} />
                {comparison.lifecycle && (
                  <LifecycleChart stages={comparison.lifecycle} />
                )}
                {comparison.assessment && (
                  <div className="source-card">
                    <strong>Category estimate</strong>
                    <p>
                      {comparison.assessment.name} ·{" "}
                      {comparison.assessment.climate_kg_co2e_per_kg} kg CO₂e/kg
                    </p>
                    <a
                      href={comparison.assessment.source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View source <ArrowUpRight size={14} />
                    </a>
                  </div>
                )}
                <h3>Comparable alternatives</h3>
                {comparison.candidates.length ? (
                  comparison.candidates.map((item) => (
                    <CompareLine
                      key={item.code}
                      item={item}
                      onAdd={add}
                      busy={busy || !ready}
                      swap={
                        basket.lines.some(
                          (line) =>
                            line.code === comparison.original.code &&
                            !line.locked,
                        )
                          ? () =>
                              mutate({
                                action: "swap",
                                code: comparison.original.code,
                                nextCode: item.code,
                                offerId: item.offer._id,
                              })
                          : null
                      }
                    />
                  ))
                ) : (
                  <p className="subtle">
                    No eligible dated offers in this beverage family.
                  </p>
                )}
              </>
            ) : (
              !notice && <p role="status">Loading comparison…</p>
            ))}
          {drawer === "basket" && (
            <>
              {!basket.lines.length && (
                <div className="empty">
                  <ShoppingBag />
                  <h3>Your list is empty</h3>
                  <p>Add a product to start planning.</p>
                </div>
              )}
              {basket.lines.map((item) => (
                <article key={item.code} className="basket-line">
                  <div>
                    <strong>{names(item.name)}</strong>
                    <small>
                      {item.quantity} · {euro(item.offer.cents)} per pack
                    </small>
                  </div>
                  <div className="quantity">
                    <button
                      aria-label={"Decrease " + names(item.name)}
                      disabled={busy || item.packs <= 1}
                      onClick={() =>
                        mutate({
                          action: "set",
                          code: item.code,
                          offerId: item.offer._id,
                          packs: item.packs - 1,
                        })
                      }
                    >
                      <Minus size={15} />
                    </button>
                    <b>{item.packs}</b>
                    <button
                      aria-label={"Increase " + names(item.name)}
                      disabled={busy}
                      onClick={() =>
                        mutate({
                          action: "set",
                          code: item.code,
                          offerId: item.offer._id,
                          packs: item.packs + 1,
                        })
                      }
                    >
                      <Plus size={15} />
                    </button>
                    <button
                      aria-label={item.locked ? "Unlock item" : "Lock item"}
                      disabled={busy}
                      onClick={() =>
                        mutate({
                          action: "lock",
                          code: item.code,
                          locked: !item.locked,
                        })
                      }
                    >
                      {item.locked ? <Lock size={16} /> : <Unlock size={16} />}
                    </button>
                    <button
                      aria-label={"Remove " + names(item.name)}
                      disabled={busy}
                      onClick={() =>
                        mutate({ action: "remove", code: item.code })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </article>
              ))}
              {!!basket.lines.length && (
                <>
                  <div className="basket-total">
                    <span>Observed total</span>
                    <strong>{euro(basket.total)}</strong>
                  </div>
                  <form
                    className="plan-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      compute();
                    }}
                  >
                    <label>
                      Budget (€)
                      <input
                        type="number"
                        min="0"
                        max="10000"
                        step=".01"
                        value={budget}
                        onChange={(event) => setBudget(event.target.value)}
                      />
                    </label>
                    <button className="primary-button" type="submit">
                      <Sparkles size={17} /> Find a plan
                    </button>
                  </form>
                  <button className="secondary-button" onClick={makeList}>
                    Prepare retailer list <ChevronRight size={16} />
                  </button>
                </>
              )}
              {job?.result?.lines && (
                <div className="source-card">
                  <strong>Plan · {euro(job.result.total)}</strong>
                  <p>
                    {job.result.status === "optimal"
                      ? "Optimal for the dated candidate offers."
                      : "Feasible plan."}
                  </p>
                  {job.result.lines.map((line) => (
                    <p key={line.original}>
                      {line.change ? "Swap" : "Keep"} · {names(line.name)} ·{" "}
                      {euro(line.cents)}
                    </p>
                  ))}
                  <button
                    className="primary-button"
                    onClick={async () => {
                      if (await mutate({ action: "apply_plan", job: job.id }))
                        setJob(null);
                    }}
                  >
                    Apply plan <Check size={16} />
                  </button>
                </div>
              )}
              {job?.status === "completed" && !job?.result?.lines && (
                <p className="inline-status">
                  No feasible plan was found for this budget.
                </p>
              )}
              {handoff && (
                <div className="source-card">
                  <strong>Retailer list</strong>
                  <p>{handoff.note}</p>
                  {handoff.items.map((item) => (
                    <a
                      key={item.code}
                      href={item.offer}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {item.packs} × {names(item.name)}{" "}
                      <ArrowUpRight size={15} />
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
          {drawer === "upload" && (
            <>
              <div className="filters">
                {[
                  ["photo", "Product photo"],
                  ["document", "Document or label"],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    aria-pressed={uploadMode === mode}
                    onClick={() => {
                      setUploadMode(mode);
                      setJob(null);
                      polling.current++;
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p>
                {capabilities?.uploads
                  ? uploadMode === "photo"
                    ? "Photograph the pack or its barcode and review any suggested matches."
                    : "Upload a label image or a text-layer PDF to extract fields for review."
                  : "Try a sample barcode or label to see the worker process a file."}
              </p>
              {capabilities?.uploads && (
                <label className="upload-label">
                  <Camera size={20} />
                  <span>Choose file</span>
                  <input
                    type="file"
                    onChange={files}
                    accept={
                      uploadMode === "photo"
                        ? "image/jpeg,image/png,image/webp"
                        : "image/jpeg,image/png,image/webp,application/pdf"
                    }
                  />
                </label>
              )}
              {capabilities?.samples && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={runSample}
                >
                  Run sample {uploadMode === "photo" ? "barcode" : "PDF"}
                </button>
              )}
              {job?.result?.product && (
                <CompareLine
                  item={job.result.product}
                  onAdd={add}
                  busy={busy || !ready}
                />
              )}
              {job?.result?.candidates?.map((item) => (
                <button
                  className="secondary-button"
                  key={item.code || item.product.code}
                  onClick={() => compare(item.code || item.product.code)}
                >
                  Review {names(item.name || item.product.name)}
                </button>
              ))}
              {job?.result?.claims && (
                <div className="source-card">
                  <strong>{job.result.claims.length} fields to review</strong>
                  {job.result.claims.slice(0, 12).map((claim, index) => (
                    <p key={index}>
                      {claim.field} · {claim.value} {claim.unit}
                      {claim.source?.page ? ` · page ${claim.source.page}` : ""}
                    </p>
                  ))}
                </div>
              )}
              {job?.status === "completed" &&
                !job.result?.product &&
                !job.result?.claims &&
                !job.result?.candidates?.length && (
                  <p>No matching barcode found in the catalog.</p>
                )}
            </>
          )}
          {job && job.status !== "completed" && (
            <p className="inline-status" role="status">
              {job.status === "dead" ? job.error : `Processing · ${job.status}`}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
function CompareLine({ item, onAdd, busy, swap }) {
  return (
    <article className="compare-line">
      <div className="compare-photo">
        <Pack product={item} />
      </div>
      <div>
        <strong>{names(item.name)}</strong>
        <small>
          {item.quantity}{" "}
          {item.offer &&
            `· ${euro(item.offer.cents)} · observed ${date(item.offer.validAt)}`}
        </small>
        {item.pricePerL !== null && item.pricePerL !== undefined && (
          <small>{euro(item.pricePerL)}/L</small>
        )}
        {item.offer && (
          <a href={item.offer.source} target="_blank" rel="noreferrer">
            Price observation
          </a>
        )}
        {swap && (
          <button
            className="secondary-button small-button"
            disabled={busy}
            onClick={swap}
          >
            Swap in my list
          </button>
        )}
      </div>
      <button
        type="button"
        className="add-button"
        disabled={!item.offer || busy}
        onClick={() => onAdd(item)}
        aria-label={"Add " + names(item.name) + " to list"}
      >
        <Plus size={18} />
      </button>
    </article>
  );
}

function ProductFootprint({ footprint }) {
  if (!footprint)
    return (
      <p className="subtle">
        Pack footprint unavailable. Pack volume is required.
      </p>
    );
  const format = (value) =>
    new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
  return (
    <section className="source-card" aria-label="Product footprint">
      <strong>Product footprint · Simulated</strong>
      <dl className="footprint-grid">
        <div>
          <dt>Climate impact</dt>
          <dd>{format(footprint.pack.carbonGrams / 1000)} kg CO₂e / pack</dd>
          <small>
            {format(footprint.perLitre.carbonGrams / 1000)} kg CO₂e / L
          </small>
        </div>
        <div>
          <dt>Water use</dt>
          <dd>{format(footprint.pack.waterMl / 1000)} L / pack</dd>
          <small>
            {format(footprint.perLitre.waterMl / 1000)} L / L of product
          </small>
        </div>
      </dl>
      <p>
        Generated for this demo. These pack values are illustrative and should
        not be used to compare brands in the real world.
      </p>
    </section>
  );
}
