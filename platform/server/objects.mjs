import { mkdir, readFile, writeFile, link, unlink } from "node:fs/promises";
import path from "node:path";
import { Binary } from "mongodb";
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
const useMongo = process.env.OBJECT_STORE === "mongo";
let collection;

export function bindObjects(db) {
  if (useMongo) collection = db.collection("privateObjects");
}
function check(key) {
  if (!/^[a-z][a-z0-9-]*\/[a-f0-9]{64}$/.test(key))
    throw new Error("Invalid object key");
  return key;
}
export async function putObject(kind, data) {
  const sha256 = hash(data),
    key = check(kind + "/" + sha256);
  if (useMongo) {
    if (data.length > 8 * 1024 * 1024) throw new Error("Object exceeds 8 MiB");
    await collection.updateOne(
      { _id: key },
      {
        $setOnInsert: { content: new Binary(data), createdAt: new Date() },
      },
      { upsert: true },
    );
  } else if (remote) {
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
  if (useMongo) {
    const object = await collection.findOne({ _id: key });
    if (!object) throw new Error("Private object not found");
    const content = Buffer.from(object.content.value());
    if (hash(content) !== key.split("/")[1])
      throw new Error("Private object checksum mismatch");
    return content;
  }
  if (remote) {
    const obj = await remote.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    return Buffer.from(await obj.Body.transformToByteArray());
  }
  return readFile(path.join(base, key));
}
export const objectDriver = useMongo
  ? "private MongoDB objects"
  : remote
    ? "private S3"
    : "private filesystem";
