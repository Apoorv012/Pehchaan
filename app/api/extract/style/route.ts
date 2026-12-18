import { currentAccountId } from "@/lib/auth/session";
import { withFallback } from "@/lib/ai/gemini";
import { analyseStyleImage, analyseStyleLink, analyseStyleText, traitsFromKeywords } from "@/lib/style/analyse";

/**
 * POST multipart → { ok: true, traits, title? } | { ok: false, reason }
 *   kind=photo + image   (a screenshot or photo of a design they like, resized in the browser)
 *   kind=link  + url     (website or Pinterest pin)
 *   kind=text  + text    (their own description; works without AI via keywords)
 */
export async function POST(req: Request) {
  // AI calls cost money: only for logged-in owners.
  if (!(await currentAccountId())) return Response.json({ error: "login" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Expected form data" }, { status: 400 });
  const kind = String(form.get("kind") ?? "");

  if (kind === "photo") {
    const f = form.get("image");
    if (!(f instanceof File) || !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 4 * 1024 * 1024) return Response.json({ error: "One JPEG/PNG/WebP under 4 MB" }, { status: 400 });
    const image = { mimeType: f.type, data: Buffer.from(await f.arrayBuffer()).toString("base64") };
    const r = await withFallback("style photo", () => analyseStyleImage(image), () => null);
    return Response.json(r.value ? { ok: true, traits: r.value } : { ok: false, reason: "ai-unavailable" });
  }
  if (kind === "link") {
    const url = String(form.get("url") ?? "").trim();
    if (!url) return Response.json({ error: "No link" }, { status: 400 });
    const r = await withFallback("style link", () => analyseStyleLink(url), () => ({ error: "ai-unavailable" as const }));
    return Response.json("traits" in r.value ? { ok: true, traits: r.value.traits, title: r.value.title } : { ok: false, reason: r.value.error });
  }
  if (kind === "text") {
    const text = String(form.get("text") ?? "").trim();
    if (!text) return Response.json({ error: "No text" }, { status: 400 });
    const r = await withFallback("style text", () => analyseStyleText(text), () => traitsFromKeywords(text));
    return Response.json({ ok: true, traits: r.value });
  }
  return Response.json({ error: "kind must be photo, link or text" }, { status: 400 });
}
