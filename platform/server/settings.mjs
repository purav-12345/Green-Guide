import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export const dbName = process.env.GREEN_GUIDE_DB || "green_guide";
export const uri =
  process.env.MONGO_URL ||
  "mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true";
export const policy = "equivalent-volume-v1";
export const schema = "pack-features-v1";
export const pipeline = "pilot-python-v1";
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(24).toString("base64url");
export const fail = (status, message, details) =>
  Object.assign(new Error(message), { status, details });
export function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max)
    throw fail(400, `${label} must be an integer from ${min} to ${max}.`);
  return value;
}
