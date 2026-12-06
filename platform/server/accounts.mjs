import { createHmac } from "node:crypto";
import { verifyToken } from "@clerk/backend";
import { fail, hash } from "./settings.mjs";

const parties = (process.env.CLERK_AUTHORIZED_PARTIES || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const secretKey = process.env.CLERK_SECRET_KEY;
const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
const bridge = process.env.GREEN_GUIDE_WEEKLY_BRIDGE_SECRET;

export const accountKey =
  secretKey && parties.length ? publishableKey || null : null;

export async function clerkOwner(req, { strict = false } = {}) {
  if (!accountKey) return null;
  const bearer = req.get("authorization")?.match(/^Bearer ([^ ]+)$/i)?.[1];
  const session =
    bearer || req.headers.cookie?.match(/(?:^|;\s*)__session=([^;]+)/)?.[1];
  if (!session || session.length > 8192) return null;
  try {
    const claims = await verifyToken(session, {
      secretKey,
      authorizedParties: parties,
    });
    if (!parties.includes(claims.azp) || typeof claims.sub !== "string")
      throw Error("Invalid session");
    return "clerk:" + hash(claims.sub);
  } catch {
    if (strict && bearer)
      throw fail(401, "Your account session expired. Sign in again.");
    return null;
  }
}

export async function bridgeWeekly(req, _res, next) {
  delete req.headers["x-green-guide-account"];
  if (bridge && req.path.startsWith("/api/weekly/")) {
    const actor = await clerkOwner(req);
    if (actor) {
      const value = actor + "." + (Math.floor(Date.now() / 1000) + 20);
      req.headers["x-green-guide-account"] =
        value + "." + createHmac("sha256", bridge).update(value).digest("hex");
    }
  }
  next();
}
