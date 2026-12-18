import mongoose from "mongoose";

/**
 * One cached Mongoose connection per server process (survives dev hot reloads).
 * With MONGODB_URI set we use it (Atlas in prod). Without it we start an in-memory
 * MongoDB so a reviewer can run the demo with nothing installed.
 */

type MemoryServer = { stop: () => Promise<boolean> };
const g = globalThis as unknown as { __mongoReady?: Promise<typeof mongoose>; __mongoMemory?: MemoryServer };

async function resolveUri(): Promise<string> {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  // The backend image has no MongoDB binary: in production a real database is required.
  if (process.env.NODE_ENV === "production") throw new Error("MONGODB_URI is not set. See deploy/.env.example.");
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  const server = await MongoMemoryServer.create();
  g.__mongoMemory = server;
  console.log("[db] MONGODB_URI not set: using an in-memory MongoDB (data resets on restart)");
  return server.getUri();
}

/**
 * Some Windows setups point Node's resolver at a local DNS that refuses SRV queries,
 * which breaks mongodb+srv:// URIs ("querySrv ECONNREFUSED"). If the SRV lookup fails,
 * fall back to public resolvers for this process.
 */
async function ensureSrvResolvable(uri: string) {
  if (!uri.startsWith("mongodb+srv://")) return;
  const host = new URL(uri.replace("mongodb+srv://", "http://")).hostname;
  const dns = await import("node:dns");
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
  } catch {
    console.warn("[db] SRV lookup failed with system DNS; retrying with public resolvers");
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
}

async function connectAndSeed(): Promise<typeof mongoose> {
  const uri = await resolveUri();
  await ensureSrvResolvable(uri);
  const conn = await mongoose.connect(uri, { dbName: process.env.MONGODB_DB ?? "pehchaan", serverSelectionTimeoutMS: 10_000 });
  // Make sure the demo business exists. ensureSeed must not call db() itself.
  const { ensureSeed } = await import("./seed");
  await ensureSeed();
  return conn;
}

/** Await this before any query. Resolves once connected and seeded. */
export function db(): Promise<typeof mongoose> {
  g.__mongoReady ??= connectAndSeed().catch((e) => {
    g.__mongoReady = undefined; // allow a retry on the next request
    throw e;
  });
  return g.__mongoReady;
}

/** Close the connection (and the in-memory server, if one was started). Used by scripts and tests. */
export async function disconnectDb(): Promise<void> {
  g.__mongoReady = undefined;
  await mongoose.disconnect();
  await g.__mongoMemory?.stop();
  g.__mongoMemory = undefined;
}
