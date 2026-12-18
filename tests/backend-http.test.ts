import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * The backend's HTTP surface (server/http.ts) against an in-memory MongoDB:
 * the token is required, the caller's account decides who may change what.
 */
delete process.env.MONGODB_URI;
process.env.MONGODB_DB = "pehchaan-test-http";
process.env.BACKEND_TOKEN = "t".repeat(40);
vi.mock("server-only", () => ({}));

const { db, disconnectDb } = await import("@/lib/db/mongo");
const { Business } = await import("@/lib/db/models");
const { emptyProfile, defaultHours } = await import("@/lib/profile/schema");
const { handler } = await import("@/server/http");

const OWNER = "6b0000000000000000000001";
let server: Server;
let base: string;
let id: string;

beforeAll(async () => {
  await db();
  server = createServer(handler());
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const biz = await Business.create({ slug: `draft-http-${Date.now()}`, status: "talk", owner: OWNER, profile: { ...emptyProfile("en"), name: "Gupta Tailors" } });
  id = String(biz._id);
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
  await disconnectDb();
});

const call = (name: string, args: unknown[], headers: Record<string, string> = {}) =>
  fetch(`${base}/rpc/${name}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${"t".repeat(40)}`, ...headers }, body: JSON.stringify({ args }) });

describe("backend http", () => {
  it("answers /health without a token, and nothing else", async () => {
    expect(await (await fetch(`${base}/health`)).json()).toEqual({ ok: true, db: true });
    expect((await fetch(`${base}/rpc/config`, { method: "POST", body: "{}" })).status).toBe(401);
    expect((await fetch(`${base}/rpc/config`, { method: "POST", headers: { authorization: "Bearer wrong" }, body: "{}" })).status).toBe(401);
  });

  it("runs a service and returns its value", async () => {
    const r = await call("getBusiness", [id]);
    expect(r.status).toBe(200);
    expect((await r.json()).value).toMatchObject({ _id: id, profile: { name: "Gupta Tailors" } });
  });

  it("lets the owner save, and refuses anyone else", async () => {
    expect((await call("saveHours", [id, defaultHours()], { "x-account-id": OWNER })).status).toBe(200);
    const other = await call("saveHours", [id, defaultHours()], { "x-account-id": "6b0000000000000000000002" });
    expect(other.status).toBe(403);
    expect(await other.json()).toEqual({ error: "Not allowed" });
    expect((await call("saveHours", [id, defaultHours()])).status).toBe(403); // logged out
  });

  it("returns redirects as data for the Vercel action to follow", async () => {
    const r = await call("finishTalk", [id], { "x-account-id": OWNER });
    expect((await r.json()).value).toEqual({ redirect: `/start/${id}/menu` });
  });

  it("404s unknown services, including prototype names", async () => {
    expect((await call("dropDatabase", [])).status).toBe(404);
    expect((await call("constructor", [])).status).toBe(404);
    expect((await call("toString", [])).status).toBe(404);
  });

  it("refuses AI extraction for logged-out callers", async () => {
    const form = new FormData();
    form.set("kind", "text");
    form.set("text", "Kaju katli 900/kg");
    const r = await fetch(`${base}/extract/menu`, { method: "POST", headers: { authorization: `Bearer ${"t".repeat(40)}` }, body: form });
    expect(r.status).toBe(401);
  });
});
