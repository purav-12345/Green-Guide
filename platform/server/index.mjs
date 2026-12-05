import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import { timingSafeEqual } from "node:crypto";
import { connect } from "./store.mjs";
import {
  seedCatalog,
  search,
  alternatives,
  config,
  families,
} from "./catalog.mjs";
import {
  identity,
  basketView,
  mutateBasket,
  handoff,
  compareDecision,
} from "./basket.mjs";
import { enqueue, optimizeJob, upload, jobView } from "./jobs.mjs";
import { instrument, startTracing, telemetry, shopper } from "./telemetry.mjs";
import { fail, hash, integer } from "./settings.mjs";
import { objectDriver, putObject } from "./objects.mjs";

const exactAdmin = (value) => {
  const secret = process.env.GREEN_GUIDE_OPS_TOKEN;
  return (
    !!secret &&
    typeof value === "string" &&
    timingSafeEqual(Buffer.from(hash(value)), Buffer.from(hash(secret)))
  );
};
function requireAdmin(req) {
  if (!exactAdmin(req.get("authorization")?.replace(/^Bearer /, "")))
    throw fail(403, "Operator credentials required.");
}
const app = express();
app.disable("x-powered-by");
app.use(instrument);
app.use("/api/v1", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.get("origin");
    if (req.get("sec-fetch-site") === "cross-site")
      return next(fail(403, "Use the same storefront origin."));
    if (origin) {
      const hosts = [
        req.get("host"),
        req.get("x-forwarded-host"),
        process.env.GREEN_GUIDE_PUBLIC_HOST,
      ]
        .filter(Boolean)
        .flatMap((v) => v.split(",").map((x) => x.trim()));
      try {
        if (!hosts.includes(new URL(origin).host))
          return next(fail(403, "Use the same storefront origin."));
      } catch {
        return next(fail(403, "Invalid origin."));
      }
    }
  }
  next();
});
const context = await connect();
const { db } = context;
if (!(await config(db))) await seedCatalog(db);
const sdk = startTracing();
app.get("/api/v1/health", async (_req, res) => {
  await db.command({ ping: 1 });
  res.json({ ok: true, storage: "MongoDB" });
});
app.get("/api/v1/catalog", async (req, res) => {
  const family = String(req.query.family || "");
  if (
    family &&
    !families.map((f) => f[0]).includes(family) &&
    family !== "plant"
  )
    throw fail(400, "Unknown category.");
  const setting = await config(db);
  const data = await db
    .collection("datasets")
    .findOne({ _id: setting.catalogVersion }, { projection: { objects: 0 } });
  const products = await search(db, {
    query: String(req.query.q || "").slice(0, 160),
    family,
    limit: integer(Number(req.query.limit || 24), 1, 50, "Limit"),
  });
  res.json({
    products,
    source: data.source,
    catalogVersion: data.catalogVersion,
    families: families.map((f) => f[0]),
  });
});
app.get("/api/v1/compare/:code", async (req, res) => {
  const started = Date.now();
  const labels = String(req.query.labels || "")
    .split(",")
    .filter(Boolean)
    .slice(0, 12);
  const maxCents =
    req.query.maxCents === undefined
      ? undefined
      : integer(Number(req.query.maxCents), 0, 1e6, "Budget");
  const owner = await identity(db, req, res, false);
  const result = await alternatives(db, req.params.code, {
    labels,
    maxCents,
    owner,
  });
  await compareDecision(db, owner, result, req.telemetry.id);
  if (result.candidates.length) shopper.inc({ kind: "comparison" });
  else shopper.inc({ kind: "comparison_empty" });
  res.set("Server-Timing", `comparison;dur=${Date.now() - started}`);
  res.json(result);
});
app.get("/api/v1/basket", async (req, res) =>
  res.json(await basketView(db, await identity(db, req, res))),
);
app.post(
  "/api/v1/basket",
  express.json({ limit: "64kb" }),
  async (req, res) => {
    const owner = await identity(db, req, res);
    const result = await mutateBasket(
      context,
      owner,
      req.body || {},
      req.get("idempotency-key"),
      req.telemetry.id,
    );
    if (!result.replayed) shopper.inc({ kind: "basket_edit" });
    res.json(result);
  },
);
app.post(
  "/api/v1/basket/handoff",
  express.json({ limit: "8kb" }),
  async (req, res) => {
    const result = await handoff(
      context,
      await identity(db, req, res),
      req.body?.revision,
      req.telemetry.id,
    );
    shopper.inc({ kind: "handoff" });
    res.json(result);
  },
);
app.post(
  "/api/v1/jobs/optimize",
  express.json({ limit: "8kb" }),
  async (req, res) => {
    res
      .status(202)
      .json(
        await optimizeJob(
          db,
          await identity(db, req, res),
          req.body || {},
          req.telemetry,
        ),
      );
  },
);
app.post(
  "/api/v1/jobs/:type",
  express.raw({ type: ["image/*", "application/pdf"], limit: "8mb" }),
  async (req, res) => {
    if (!["photo", "document"].includes(req.params.type))
      throw fail(404, "Unknown processing job.");
    res
      .status(202)
      .json(
        await upload(
          db,
          await identity(db, req, res),
          req.params.type,
          req.body,
          req.get("content-type") || "",
          req.telemetry,
        ),
      );
  },
);
app.get("/api/v1/jobs/:id", async (req, res) => {
  const job = await db
    .collection("jobs")
    .findOne({
      _id: req.params.id,
      owner: (await identity(db, req, res, false)) || "invalid",
    });
  if (!job) throw fail(404, "Job unavailable.");
  res.json(jobView(job));
});
app.get("/api/v1/operations", async (_req, res) => {
  const [
    jobs,
    runs,
    active,
    staged,
    events,
    catalog,
    variants,
    assessments,
    offers,
    oldest,
  ] = await Promise.all([
    db
      .collection("jobs")
      .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
      .toArray(),
    db
      .collection("runs")
      .find({}, { projection: { artifacts: 0 } })
      .sort({ createdAt: -1 })
      .limit(7)
      .toArray(),
    db.collection("settings").findOne({ _id: "activeRelease" }),
    db.collection("settings").findOne({ _id: "stagedRelease" }),
    db
      .collection("events")
      .aggregate([{ $group: { _id: "$kind", count: { $sum: 1 } } }])
      .toArray(),
    config(db),
    db.collection("variants").countDocuments({ listed: true }),
    db.collection("assessments").countDocuments({}),
    db.collection("offers").countDocuments({}),
    db
      .collection("jobs")
      .find({ status: { $in: ["queued", "retry", "running"] } })
      .sort({ createdAt: 1 })
      .limit(1)
      .next(),
  ]);
  const shadow =
    staged?.mode === "shadow"
      ? await db
          .collection("releaseObservations")
          .findOne({ _id: staged.release })
      : null;
  res.json({
    jobs,
    runs,
    active,
    staged,
    shadow,
    events,
    catalog,
    variants,
    assessments,
    offers,
    objectDriver,
    oldestJobSeconds: oldest
      ? Math.round((Date.now() - oldest.createdAt.getTime()) / 1000)
      : null,
  });
});
app.get("/api/v1/metrics", async (req, res) =>
  res.type(telemetry.contentType).send(await telemetry.metrics()),
);
app.post(
  "/api/v1/operator/evaluate",
  express.json({ limit: "8kb" }),
  async (req, res) => {
    requireAdmin(req);
    const catalog = await config(db);
    res
      .status(202)
      .json(
        await enqueue(db, {
          type: "evaluate",
          owner: "operator",
          trace: req.telemetry,
          payload: {
            catalogVersion: catalog.catalogVersion,
            requestVersion: String(req.body?.requestVersion || "manual").slice(
              0,
              100,
            ),
          },
        }),
      );
  },
);
app.post(
  "/api/v1/operator/offers",
  express.json({ limit: "128kb" }),
  async (req, res) => {
    requireAdmin(req);
    const document = req.body;
    if (
      !document ||
      !Array.isArray(document.offers) ||
      !document.offers.length ||
      document.offers.length > 300
    )
      throw fail(400, "Provide between one and 300 dated offers.");
    const reference = await putObject(
      "datasets",
      Buffer.from(JSON.stringify(document)),
    );
    res
      .status(202)
      .json(
        await enqueue(db, {
          type: "import_offers",
          owner: "operator",
          trace: req.telemetry,
          payload: { reference },
        }),
      );
  },
);
app.get("/api/v1/operator/jobs", async (req, res) => {
  requireAdmin(req);
  res.json({
    jobs: (
      await db
        .collection("jobs")
        .find({ status: { $in: ["dead", "retry"] } })
        .sort({ createdAt: -1 })
        .limit(30)
        .toArray()
    ).map(jobView),
  });
});
app.get("/api/v1/operator/assets/:key", async (req, res) => {
  requireAdmin(req);
  const { getObject } = await import("./objects.mjs");
  res
    .type("application/octet-stream")
    .attachment("artifact.json")
    .send(await getObject(req.params.key));
});
const legacy = process.env.LEGACY_PILOT_URL;
if (legacy) {
  app.use(
    createProxyMiddleware({
      target: legacy,
      changeOrigin: false,
      proxyTimeout: 12000,
      pathFilter: (pathname) =>
        pathname === "/tools" ||
        pathname === "/weekly" ||
        pathname.startsWith("/assets/") ||
        (pathname.startsWith("/api/") && !pathname.startsWith("/api/v1/")),
      pathRewrite: { "^/tools$": "/" },
    }),
  );
}
app.use((_req, res) =>
  res.status(404).json({ error: "Page or API route not found." }),
);
app.use((error, req, res, _next) => {
  const status = error.status || error.statusCode || 500;
  if (status >= 500)
    console.error(
      JSON.stringify({
        request: req.telemetry?.id,
        error: error.name,
        message: error.message,
      }),
    );
  res
    .status(status)
    .json({
      error:
        status >= 500
          ? "The service could not complete this request."
          : error.message,
      details: error.details,
      request: req.telemetry?.id,
    });
});
const server = app.listen(
  Number(process.env.API_PORT || 5100),
  process.env.API_HOST || "127.0.0.1",
  () => console.log("Green Guide Express API is ready"),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () =>
    server.close(async () => {
      await context.client.close();
      await sdk.shutdown();
    }),
  );
