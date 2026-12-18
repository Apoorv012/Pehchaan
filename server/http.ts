import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import mongoose from "mongoose";
import { HttpError, type Ctx } from "./ctx";
import { extractMenu, extractStyle, getPhoto, stt, tts, uploadPhoto, type RawHandler } from "./routes";
import { rpc } from "./rpc";

/**
 * The backend's HTTP surface. Only the Vercel app calls it:
 *   every request carries `Authorization: Bearer <BACKEND_TOKEN>`;
 *   `x-account-id` is the logged-in account the Vercel app verified from its session cookie;
 *   `x-ui-lang` is the app language the owner picked.
 * GET /health is the only open path (for Docker and Caddy health checks).
 */

const MAX_BODY_BYTES = 25 * 1024 * 1024; // the largest real request is 5 menu photos of ≤4 MB

const RAW: Record<string, RawHandler> = {
  "POST /stt": stt,
  "POST /tts": tts,
  "POST /photo": uploadPhoto,
  "POST /extract/menu": extractMenu,
  "POST /extract/style": extractStyle,
};

export function backendToken(): string {
  const t = process.env.BACKEND_TOKEN?.trim() ?? "";
  if (t.length < 32) throw new Error("BACKEND_TOKEN is missing or too short (32+ characters). See .env.example.");
  return t;
}

function authorised(header: string | undefined, token: string): boolean {
  const given = Buffer.from(header?.replace(/^Bearer\s+/i, "") ?? "");
  const want = Buffer.from(token);
  return given.length === want.length && timingSafeEqual(given, want);
}

function ctxFrom(req: IncomingMessage): Ctx {
  const id = String(req.headers["x-account-id"] ?? "");
  const lang = req.headers["x-ui-lang"];
  return { accountId: /^[a-f0-9]{24}$/.test(id) ? id : null, lang: lang === "en" || lang === "hi" ? lang : undefined };
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const declared = Number(req.headers["content-length"] ?? 0);
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, "Too large");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "Too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function send(res: ServerResponse, out: Response) {
  const headers: Record<string, string> = {};
  out.headers.forEach((v, k) => (headers[k] = v));
  res.writeHead(out.status, headers);
  res.end(Buffer.from(await out.arrayBuffer()));
}

const json = (status: number, body: unknown) => Response.json(body, { status });

async function route(req: IncomingMessage, token: string): Promise<Response> {
  const url = new URL(req.url ?? "/", "http://backend");
  const method = req.method ?? "GET";
  const path = url.pathname.replace(/\/+$/, "") || "/";

  // Open, for Docker and Caddy. Says only whether the database is connected (handy when checking the Atlas allowlist).
  if (method === "GET" && path === "/health") return json(200, { ok: true, db: mongoose.connection.readyState === 1 });
  if (!authorised(req.headers.authorization, token)) return json(401, { error: "Unauthorised" });
  const ctx = ctxFrom(req);

  const photo = path.match(/^\/photo\/([^/]+)$/);
  if (method === "GET" && photo) return getPhoto(new Request(url), ctx, photo[1]);

  const raw = RAW[`${method} ${path}`];
  if (raw) {
    const body = await readBody(req);
    const headers = new Headers();
    if (req.headers["content-type"]) headers.set("content-type", String(req.headers["content-type"]));
    return raw(new Request(url, { method, headers, body: new Uint8Array(body) }), ctx);
  }

  const call = path.match(/^\/rpc\/([A-Za-z]+)$/);
  if (method === "POST" && call && Object.hasOwn(rpc, call[1])) {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}") as { args?: unknown };
    const args = Array.isArray(body.args) ? body.args : [];
    const fn = rpc[call[1] as keyof typeof rpc] as (ctx: Ctx, ...a: unknown[]) => Promise<unknown>;
    const value = await fn(ctx, ...args);
    return json(200, { value: value ?? null });
  }
  return json(404, { error: "Not found" });
}

/** The request handler for node:http. */
export function handler() {
  const token = backendToken();
  return async (req: IncomingMessage, res: ServerResponse) => {
    const started = Date.now();
    let out: Response;
    try {
      out = await route(req, token);
    } catch (e) {
      if (e instanceof HttpError) out = json(e.status, { error: e.message });
      else if (e instanceof SyntaxError) out = json(400, { error: "Bad JSON" });
      else {
        console.error(`[backend] ${req.method} ${req.url}`, e);
        out = json(500, { error: "Internal error" });
      }
    }
    await send(res, out).catch(() => res.destroy());
    if (req.url !== "/health") console.log(`[backend] ${req.method} ${req.url} ${out.status} ${Date.now() - started}ms`);
  };
}
