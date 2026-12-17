import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Fetch a page an owner pasted (IndiaMART, Justdial, Zomato, Pinterest, their own site).
 * Guards: http(s) only, public addresses only (no localhost / private ranges, re-checked on
 * every redirect), a size cap and a timeout. Many big sites block bots; callers treat
 * { ok: false } as "ask for a screenshot instead".
 */

export type FetchedPage =
  | { ok: true; url: string; html: string; text: string; title?: string; ogImage?: string; themeColor?: string }
  | { ok: false; reason: "invalid-url" | "blocked" | "not-found" | "unreadable" | "timeout" };

const MAX_BYTES = 2_000_000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::") return true;
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapped = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateIp(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export async function isPublicUrl(raw: string): Promise<URL | null> {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) return null;
  try {
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return null;
  } catch {
    return null;
  }
  return url;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

/** Visible text of a page, roughly: scripts/styles/nav chrome removed, block tags become new lines. */
export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|iframe|template)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<\/?(p|div|li|tr|h[1-6]|br|section|article|td|th|dd|dt)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function meta(html: string, name: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag?.match(/content=["']([^"']+)["']/i)?.[1];
}

export async function fetchPage(raw: string, timeoutMs = 9000): Promise<FetchedPage> {
  let url = await isPublicUrl(raw);
  if (!url) return { ok: false, reason: "invalid-url" };
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    let res: Response | null = null;
    for (let hop = 0; hop < 5; hop++) {
      res = await fetch(url, { redirect: "manual", signal, headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "en-IN,en;q=0.9,hi;q=0.8" } });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        const next = await isPublicUrl(new URL(loc, url).toString());
        if (!next) return { ok: false, reason: "invalid-url" };
        url = next;
        continue;
      }
      break;
    }
    if (!res) return { ok: false, reason: "unreadable" };
    if (res.status === 404 || res.status === 410) return { ok: false, reason: "not-found" };
    if (!res.ok) return { ok: false, reason: "blocked" };
    if (!/html|xml|text/i.test(res.headers.get("content-type") ?? "text/html")) return { ok: false, reason: "unreadable" };

    const reader = res.body?.getReader();
    if (!reader) return { ok: false, reason: "unreadable" };
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    void reader.cancel().catch(() => {});
    const html = new TextDecoder().decode(Buffer.concat(chunks));
    const ogImage = meta(html, "og:image");
    return {
      ok: true,
      url: url.toString(),
      html,
      text: htmlToText(html),
      title: decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "") || undefined,
      ogImage: ogImage ? new URL(decode(ogImage), url).toString() : undefined,
      themeColor: meta(html, "theme-color"),
    };
  } catch (e) {
    return { ok: false, reason: (e as Error).name === "TimeoutError" ? "timeout" : "unreadable" };
  }
}

/** Download an image (e.g. an og:image) as base64 for the vision model, with the same guards. */
export async function fetchImage(raw: string, maxBytes = 4_000_000): Promise<{ mimeType: string; data: string } | null> {
  const url = await isPublicUrl(raw);
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "user-agent": UA } });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) return null;
    return { mimeType: type, data: buf.toString("base64") };
  } catch {
    return null;
  }
}
