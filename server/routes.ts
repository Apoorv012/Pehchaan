import "server-only";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { withFallback } from "@/lib/ai/gemini";
import { db } from "@/lib/db/mongo";
import { Photo } from "@/lib/db/models";
import { extractFromImages, extractFromLink, extractFromText } from "@/lib/menu/extract";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_SHOP, PHOTO_TYPES } from "@/lib/photos";
import { analyseStyleImage, analyseStyleLink, analyseStyleText, traitsFromKeywords } from "@/lib/style/analyse";
import { MAX_AUDIO_BYTES, MAX_TTS_CHARS, speak, transcribe, VoiceUnavailable } from "@/lib/voice/sarvam";
import { canEdit, type Ctx } from "./ctx";

/**
 * Endpoints that carry files or audio rather than JSON. The Vercel app forwards its own
 * /api/... requests here unchanged (app/api/*), so the browser never talks to this server.
 */

export type RawHandler = (req: Request, ctx: Ctx, param?: string) => Promise<Response>;

/** POST multipart { audio } → { text }. 503 means "use the browser's own speech instead". */
export const stt: RawHandler = async (req) => {
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "No audio" }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return Response.json({ error: "Recording too long" }, { status: 413 });
  try {
    return Response.json(await transcribe(audio));
  } catch (e) {
    const reason = e instanceof VoiceUnavailable ? e.reason : "api-error";
    if (reason !== "no-key") console.warn("[stt]", (e as Error).message);
    return Response.json({ error: reason }, { status: 503 });
  }
};

const TtsBody = z.object({ text: z.string().trim().min(1).max(MAX_TTS_CHARS), lang: z.enum(["en", "hi"]) });

/** POST { text, lang } → audio/mpeg. 503 means "use the browser's own speech instead". */
export const tts: RawHandler = async (req) => {
  const body = TtsBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: z.prettifyError(body.error) }, { status: 400 });
  try {
    const mp3 = await speak(body.data.text, body.data.lang);
    return new Response(mp3 as BodyInit, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=86400" } });
  } catch (e) {
    const reason = e instanceof VoiceUnavailable ? e.reason : "api-error";
    if (reason !== "no-key") console.warn("[tts]", (e as Error).message);
    return Response.json({ error: reason }, { status: 503 });
  }
};

/** POST multipart { business, photo } → { url }. The photo is already resized in the browser. */
export const uploadPhoto: RawHandler = async (req, ctx) => {
  const form = await req.formData().catch(() => null);
  const business = String(form?.get("business") ?? "");
  const file = form?.get("photo");
  if (!isValidObjectId(business)) return Response.json({ error: "bad-business" }, { status: 400 });
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: "no-photo" }, { status: 400 });
  if (!PHOTO_TYPES.includes(file.type)) return Response.json({ error: "not-a-photo" }, { status: 415 });
  if (file.size > MAX_PHOTO_BYTES) return Response.json({ error: "too-big" }, { status: 413 });
  await db();
  if (!(await canEdit(ctx, business))) return Response.json({ error: "not-allowed" }, { status: 403 });
  if ((await Photo.countDocuments({ business })) >= MAX_PHOTOS_PER_SHOP) return Response.json({ error: "too-many" }, { status: 429 });
  const data = Buffer.from(await file.arrayBuffer());
  const photo = await Photo.create({ business, data, mime: file.type, bytes: data.length });
  return Response.json({ url: `/api/photo/${photo._id}` });
};

/** A stored photo. Photos never change (a new upload gets a new id), so browsers may keep them forever. */
export const getPhoto: RawHandler = async (_req, _ctx, id) => {
  if (!id || !isValidObjectId(id)) return new Response("Not found", { status: 404 });
  await db();
  const photo = await Photo.findById(id, { data: 1, mime: 1 }).lean();
  if (!photo) return new Response("Not found", { status: 404 });
  const bytes = photo.data instanceof Buffer ? photo.data : Buffer.from((photo.data as unknown as { buffer: ArrayBuffer }).buffer);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": photo.mime, "Cache-Control": "public, max-age=31536000, immutable" } });
};

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPE = /^image\/(jpeg|png|webp)$/;

/**
 * POST multipart → ExtractResult:
 *   kind=photo + images (≤5 files, resized in the browser to ≤1600 px JPEG)
 *   kind=text  + text
 *   kind=link  + url
 *   category (optional): helps the model, e.g. "sweet shop"
 */
export const extractMenu: RawHandler = async (req, ctx) => {
  // AI calls cost money: only for logged-in owners.
  if (!ctx.accountId) return Response.json({ error: "login" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Expected form data" }, { status: 400 });
  const kind = String(form.get("kind") ?? "");
  const category = String(form.get("category") ?? "").slice(0, 60) || undefined;

  if (kind === "photo") {
    const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return Response.json({ error: "No photos" }, { status: 400 });
    if (files.length > MAX_IMAGES) return Response.json({ error: `At most ${MAX_IMAGES} photos` }, { status: 400 });
    if (files.some((f) => !IMAGE_TYPE.test(f.type) || f.size > MAX_IMAGE_BYTES)) return Response.json({ error: "Photos must be JPEG/PNG/WebP under 4 MB" }, { status: 400 });
    const images = await Promise.all(files.map(async (f) => ({ mimeType: f.type, data: Buffer.from(await f.arrayBuffer()).toString("base64") })));
    return Response.json(await extractFromImages(images, category));
  }
  if (kind === "text") {
    const text = String(form.get("text") ?? "").trim();
    if (!text) return Response.json({ error: "No text" }, { status: 400 });
    return Response.json(await extractFromText(text, category));
  }
  if (kind === "link") {
    const url = String(form.get("url") ?? "").trim();
    if (!url) return Response.json({ error: "No link" }, { status: 400 });
    return Response.json(await extractFromLink(url, category));
  }
  return Response.json({ error: "kind must be photo, text or link" }, { status: 400 });
};

/**
 * POST multipart → { ok: true, traits, title? } | { ok: false, reason }
 *   kind=photo + image   (a screenshot or photo of a design they like, resized in the browser)
 *   kind=link  + url     (website or Pinterest pin)
 *   kind=text  + text    (their own description; works without AI via keywords)
 */
export const extractStyle: RawHandler = async (req, ctx) => {
  if (!ctx.accountId) return Response.json({ error: "login" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Expected form data" }, { status: 400 });
  const kind = String(form.get("kind") ?? "");

  if (kind === "photo") {
    const f = form.get("image");
    if (!(f instanceof File) || !IMAGE_TYPE.test(f.type) || f.size > MAX_IMAGE_BYTES) return Response.json({ error: "One JPEG/PNG/WebP under 4 MB" }, { status: 400 });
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
};
