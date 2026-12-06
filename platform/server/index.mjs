import { favorite, recordInteraction } from "./interactions.mjs";
import { leaderboard } from "./leaderboard.mjs";
import { personalDashboard } from "./personal.mjs";
import { readProfile, updateProfile } from "./profile.mjs";
import { accountKey, bridgeWeekly } from "./accounts.mjs";
import { impactBands, seedImpact } from "./impact.mjs";
import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import { timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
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
import { fail, hash, integer, root } from "./settings.mjs";
import { bindObjects, objectDriver, putObject } from "./objects.mjs";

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
const hostedDemo = process.env.GREEN_GUIDE_HOSTED_DEMO === "1";
const samples = {
  photo: ["pack-barcode.png", "image/png"],
  document: ["price-label.pdf", "application/pdf"],
};
app.disable("x-powered-by");
app.use(instrument);
app.use(["/api/v1", "/api/weekly"], (req, res, next) => {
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
bindObjects(db);
if (!(await config(db))) await seedCatalog(db);
await seedImpact(db);
if (hostedDemo)
  await Promise.all([
    db
      .collection("demoLimits")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ...[
      ["baskets", "updatedAt"],
      ["shopperProfiles", "updatedAt"],
      ["jobs", "createdAt"],
      ["decisions", "at"],
      ["mutations", "at"],
      ["outbox", "sentAt"],
      ["events", "at"],
    ].map(([collection, field]) =>
      db
        .collection(collection)
        .createIndex({ [field]: 1 }, { expireAfterSeconds: 30 * 86400 }),
    ),
  ]);
const sdk = startTracing();
if (hostedDemo)
  app.use("/api/v1", async (req, _res, next) => {
    if (
      req.method !== "POST" &&
      req.path !== "/basket" &&
      !req.path.startsWith("/compare/")
    )
      return next();
    // Render supplies the rightmost client address. Avoid retaining IP addresses.
    const ip =
      req.get("x-forwarded-for")?.split(",").pop().trim() ||
      req.socket.remoteAddress;
    const bucket = Math.floor(Date.now() / 60000);
    const entry = await db.collection("demoLimits").findOneAndUpdate(
      { _id: hash(bucket + ":" + ip) },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date((bucket + 2) * 60000) },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (entry.count > 90)
      return next(fail(429, "The demo is busy. Try again in one minute."));
    next();
  });
app.get("/api/v1/health", async (_req, res) => {
  await db.command({ ping: 1 });
  res.json({ ok: true, storage: "MongoDB" });
});
app.get("/api/v1/capabilities", (_req, res) =>
  res.json({
    uploads: !hostedDemo,
    samples: true,
    clerkPublishableKey: accountKey,
  }),
);
app.get("/api/v1/catalog", async (req, res) => {
  const family = String(req.query.family || "");
  if (
    family &&
    !families.map((f) => f[0]).includes(family) &&
    family !== "plant"
  )
    throw fail(400, "Unknown category.");
  const impact = String(req.query.impact || "");
  if (impact && !Object.hasOwn(impactBands, impact))
    throw fail(400, "Unknown impact band.");
  const setting = await config(db);
  const data = await db
    .collection("datasets")
    .findOne({ _id: setting.catalogVersion }, { projection: { objects: 0 } });
  const products = await search(db, {
    query: String(req.query.q || "").slice(0, 160),
    family,
    impact,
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
  await recordInteraction(db, owner, result.original.code, "view");
  if (result.candidates.length) shopper.inc({ kind: "comparison" });
  else shopper.inc({ kind: "comparison_empty" });
  res.set("Server-Timing", `comparison;dur=${Date.now() - started}`);
  res.json(result);
});
app.get("/api/v1/leaderboard", async (req, res) => {
  res.json(await leaderboard(db, await identity(db, req, res, false)));
});
app.get("/api/v1/personal/dashboard", async (req, res) => {
  res.json(await personalDashboard(db, await identity(db, req, res)));
});
app.get("/api/v1/profile", async (req, res) => {
  const owner = await identity(db, req, res);
  res.json({
    ...(await readProfile(db, owner)),
    signedIn: owner.startsWith("clerk:"),
  });
});
app.post(
  "/api/v1/profile",
  express.json({ limit: "4kb" }),
  async (req, res) => {
    const owner = await identity(db, req, res);
    res.json({
      ...(await updateProfile(db, owner, req.body)),
      signedIn: owner.startsWith("clerk:"),
    });
  },
);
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
    if (!result.replayed) {
      shopper.inc({ kind: "basket_edit" });
      const code =
        req.body?.action === "swap"
          ? req.body.nextCode
          : req.body?.action === "set"
            ? req.body.code
            : null;
      if (code)
        await recordInteraction(db, owner, code, "basket").catch(() =>
          console.warn("Interaction not recorded"),
        );
    }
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
  "/api/v1/interactions/favorite",
  express.json({ limit: "2kb" }),
  async (req, res) => {
    const owner = await identity(db, req, res);
    await favorite(db, owner, req.body?.code);
    res.json({ saved: true });
  },
);
app.post("/api/v1/jobs/recommend", async (req, res) => {
  const owner = await identity(db, req, res);
  if (!(await readProfile(db, owner)).personalization)
    throw fail(403, "Enable personalization in My preferences.");
  res.status(202).json(
    await enqueue(db, {
      type: "recommend",
      owner,
      trace: req.telemetry,
      payload: { window: Math.floor(Date.now() / (5 * 60000)) },
    }),
  );
});
app.post("/api/v1/jobs/sample/:type", async (req, res) => {
  if (!Object.hasOwn(samples, req.params.type))
    throw fail(404, "Unknown sample.");
  const [file, media] = samples[req.params.type];
  const reference = await putObject(
    "samples",
    await readFile(path.join(root, "platform/public/demo", file)),
  );
  res.status(202).json(
    await enqueue(db, {
      type: req.params.type,
      owner: await identity(db, req, res),
      trace: req.telemetry,
      payload: { reference, media },
    }),
  );
});
app.post(
  "/api/v1/jobs/:type",
  (_req, _res, next) =>
    hostedDemo
      ? next(fail(403, "Use a sample file in the public demo."))
      : next(),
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
  const job = await db.collection("jobs").findOne({
    _id: req.params.id,
    owner: (await identity(db, req, res, false)) || "invalid",
  });
  if (
    !job ||
    (job.type === "recommend" &&
      !(await readProfile(db, job.owner)).personalization)
  )
    throw fail(404, "Job unavailable.");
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
    res.status(202).json(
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
    res.status(202).json(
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
  app.post("/api/weekly/account", (_req, _res, next) =>
    next(fail(410, "Use Clerk sign-in to sync your weekly list.")),
  );
  app.use(bridgeWeekly);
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
if (hostedDemo)
  app.get(["/weekly", "/tools"], (_req, res) => {
    res.redirect(303, "https://purav-12345.github.io/Green-Guide/#walkthrough");
  });
if (process.env.GREEN_GUIDE_STATIC_DIR) {
  app.use(express.static(process.env.GREEN_GUIDE_STATIC_DIR));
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
  res.status(status).json({
    error:
      status >= 500
        ? "The service could not complete this request."
        : error.message,
    details: error.details,
    request: req.telemetry?.id,
  });
});
const server = app.listen(
  Number(process.env.API_PORT || process.env.PORT || 5100),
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
