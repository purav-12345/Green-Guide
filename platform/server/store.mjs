import { MongoClient } from "mongodb";
import { dbName, uri } from "./settings.mjs";
export async function connect() {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 6000 });
  await client.connect();
  const db = client.db(dbName);
  await Promise.all([
    db.collection("variants").createIndex({
      name: "text",
      brand: "text",
      family: "text",
      searchTerms: "text",
    }),
    db.collection("variants").createIndex({ family: 1, listed: 1 }),
    db
      .collection("offers")
      .createIndex({ code: 1, location: 1, validAt: -1, knownAt: -1 }),
    db.collection("assessments").createIndex({ code: 1, knownAt: -1 }),
    db.collection("jobs").createIndex({ status: 1, nextAt: 1, leaseUntil: 1 }),
    db.collection("jobs").createIndex({ owner: 1, createdAt: -1 }),
    db
      .collection("sessions")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection("comparisonCache")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("outbox").createIndex({ sentAt: 1, at: 1 }),
    db.collection("outbox").createIndex({ owner: 1, at: -1 }),
    db
      .collection("features")
      .createIndex({ release: 1, code: 1 }, { unique: true }),
    db.collection("decisions").createIndex({ owner: 1, at: -1 }),
    db.collection("interactions").createIndex({ owner: 1, at: -1 }),
    db
      .collection("interactions")
      .createIndex({ at: 1 }, { expireAfterSeconds: 30 * 86400 }),
  ]);
  return { client, db };
}
export async function transaction(client, callback) {
  const session = client.startSession();
  try {
    return await session.withTransaction(() => callback(session));
  } finally {
    await session.endSession();
  }
}
