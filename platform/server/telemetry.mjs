import {
  trace,
  context,
  propagation,
  SpanStatusCode,
} from "@opentelemetry/api";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { ConsoleSpanExporter } from "@opentelemetry/sdk-trace-base";
import { Registry, Histogram, Counter } from "prom-client";
import { token } from "./settings.mjs";

export const telemetry = new Registry();
const duration = new Histogram({
  name: "green_guide_http_seconds",
  help: "Request duration",
  labelNames: ["method", "status", "path"],
  buckets: [0.025, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1, 2, 5],
  registers: [telemetry],
});
export const shopper = new Counter({
  name: "green_guide_shopper_events",
  help: "Aggregated shopper actions",
  labelNames: ["kind"],
  registers: [telemetry],
});
export function startTracing() {
  const sdk = new NodeSDK(
    process.env.OTEL_LOG_SPANS === "1"
      ? { traceExporter: new ConsoleSpanExporter() }
      : {},
  );
  sdk.start();
  return sdk;
}
export function instrument(req, res, next) {
  const parent = propagation.extract(context.active(), req.headers);
  const tracer = trace.getTracer("green-guide-express");
  tracer.startActiveSpan("http " + req.method, {}, parent, (span) => {
    const stop = duration.startTimer();
    const id =
      typeof req.headers["x-request-id"] === "string" &&
      /^[a-zA-Z0-9_-]{8,64}$/.test(req.headers["x-request-id"])
        ? req.headers["x-request-id"]
        : token();
    const carrier = {};
    propagation.inject(context.active(), carrier);
    req.telemetry = { id, traceparent: carrier.traceparent || null };
    res.setHeader("X-Request-Id", id);
    span.setAttribute("green_guide.request_id", id);
    res.on("finish", () => {
      const path = req.route?.path || "unmatched";
      stop({ method: req.method, status: String(res.statusCode), path });
      span.updateName(req.method + " " + path);
      span.setAttribute("http.response.status_code", res.statusCode);
      if (res.statusCode >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
      span.end();
    });
    next();
  });
}
