import { mkdir, readFile, writeFile, link, unlink } from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { root, hash, token } from "./settings.mjs";
const base =
  process.env.OBJECT_DIR || path.join(root, "platform/.private/objects");
const bucket = process.env.OBJECT_BUCKET,
  endpoint = process.env.OBJECT_ENDPOINT;
const remote = bucket
  ? new S3Client({
      endpoint: endpoint || undefined,
      forcePathStyle: !!endpoint,
      region: process.env.AWS_REGION || "us-east-1",
    })
  : null;
function check(key) {
  if (!/^[a-z][a-z0-9-]*\/[a-f0-9]{64}$/.test(key))
    throw new Error("Invalid object key");
  return key;
}
export async function putObject(kind, data) {
  const sha256 = hash(data),
    key = check(kind + "/" + sha256);
  if (remote) {
    try {
      await remote.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: data,
          IfNoneMatch: "*",
        }),
      );
    } catch (error) {
      if (error.$metadata?.httpStatusCode !== 412) throw error;
    }
  } else {
    const target = path.join(base, key),
      temp = target + "." + token();
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    try {
      await writeFile(temp, data, { flag: "wx", mode: 0o600 });
      await link(temp, target);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    } finally {
      await unlink(temp).catch(() => {});
    }
  }
  return { key, sha256, bytes: data.length };
}
export async function getObject(key) {
  check(key);
  if (remote) {
    const obj = await remote.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    return Buffer.from(await obj.Body.transformToByteArray());
  }
  return readFile(path.join(base, key));
}
export const objectDriver = remote ? "private S3" : "private filesystem";
