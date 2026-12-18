import "server-only";
import { cookies } from "next/headers";
import { currentAccountId } from "@/lib/auth/session";
import { asLang, LANG_COOKIE } from "@/lib/i18n/server";
// Types only: none of the backend's code (or its database and AI keys) is bundled into the Vercel app.
import type { Ctx } from "@/server/ctx";
import type { Rpc, RpcName } from "@/server/rpc";

/**
 * The Vercel app's way to the backend (server/, running on the VM). Server code only:
 * BACKEND_URL and BACKEND_TOKEN never reach the browser, and the browser never calls the backend.
 */

type Args<K extends RpcName> = Rpc[K] extends (ctx: Ctx, ...args: infer A) => unknown ? A : never;
type Result<K extends RpcName> = Awaited<ReturnType<Rpc[K]>>;

export class BackendError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function base(): string {
  const url = process.env.BACKEND_URL?.trim();
  if (!url) throw new Error("BACKEND_URL is not set. Start the backend (npm run backend) and see .env.example.");
  return url.replace(/\/+$/, "");
}

function token(): string {
  const t = process.env.BACKEND_TOKEN?.trim() ?? "";
  if (t.length < 32) throw new Error("BACKEND_TOKEN is missing or too short (32+ characters). See .env.example.");
  return t;
}

/** Who is asking: the account from our own signed cookie, and the app language they picked. */
async function callerHeaders(anonymous = false): Promise<Headers> {
  const h = new Headers({ authorization: `Bearer ${token()}` });
  if (anonymous) return h;
  const id = await currentAccountId();
  if (id) h.set("x-account-id", id);
  const lang = asLang((await cookies()).get(LANG_COOKIE)?.value);
  if (lang) h.set("x-ui-lang", lang);
  return h;
}

/** Call one backend service, e.g. `await backend("saveHours", id, hours)`. Typed from server/rpc.ts. */
export function backend<K extends RpcName>(name: K, ...args: Args<K>): Promise<Result<K>> {
  return call(name, args, false);
}

async function call<K extends RpcName>(name: K, args: Args<K>, anonymous: boolean): Promise<Result<K>> {
  const headers = await callerHeaders(anonymous);
  headers.set("content-type", "application/json");
  const res = await fetch(`${base()}/rpc/${name}`, { method: "POST", headers, body: JSON.stringify({ args }), cache: "no-store" });
  const body = (await res.json().catch(() => null)) as { value?: Result<K>; error?: string } | null;
  if (!res.ok) throw new BackendError(res.status, body?.error ?? `Backend error ${res.status}`);
  return body?.value as Result<K>;
}

const PASS_HEADERS = ["content-type", "cache-control"];

/**
 * Hand a browser request (a file upload, audio, a photo) to the backend unchanged and stream its
 * answer back. Used by app/api/*, so the browser keeps calling the same /api/... paths as before.
 */
export async function forward(req: Request, path: string, opts: { anonymous?: boolean } = {}): Promise<Response> {
  const headers = await callerHeaders(opts.anonymous);
  const type = req.headers.get("content-type");
  if (type) headers.set("content-type", type);
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  let res: Response;
  try {
    res = await fetch(`${base()}${path}`, { method: req.method, headers, body: hasBody ? await req.arrayBuffer() : undefined, cache: "no-store" });
  } catch (e) {
    console.error("[backend] unreachable:", (e as Error).message);
    return Response.json({ error: "backend-unreachable" }, { status: 502 });
  }
  const out = new Headers();
  for (const k of PASS_HEADERS) {
    const v = res.headers.get(k);
    if (v) out.set(k, v);
  }
  return new Response(res.body, { status: res.status, headers: out });
}

let configCache: { at: number; value: Promise<Result<"config">> } | null = null;

/** The backend's setup (is server voice on? the demo login code). Cached for a minute. */
export function backendConfig(): Promise<Result<"config">> {
  if (!configCache || Date.now() - configCache.at > 60_000) {
    const value = call("config", [], true).catch((e) => {
      configCache = null;
      throw e;
    });
    configCache = { at: Date.now(), value };
  }
  return configCache.value;
}
