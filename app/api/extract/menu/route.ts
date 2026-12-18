import { currentAccountId } from "@/lib/auth/session";
import { extractFromImages, extractFromLink, extractFromText } from "@/lib/menu/extract";

/**
 * POST multipart:
 *   kind=photo + images (≤5 files, resized in the browser to ≤1600 px JPEG)
 *   kind=text  + text
 *   kind=link  + url
 *   category (optional): helps the model, e.g. "sweet shop"
 * → ExtractResult. A route handler, not a server action, because photos exceed the action body limit.
 */

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  // AI calls cost money: only for logged-in owners.
  if (!(await currentAccountId())) return Response.json({ error: "login" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Expected form data" }, { status: 400 });
  const kind = String(form.get("kind") ?? "");
  const category = String(form.get("category") ?? "").slice(0, 60) || undefined;

  if (kind === "photo") {
    const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return Response.json({ error: "No photos" }, { status: 400 });
    if (files.length > MAX_IMAGES) return Response.json({ error: `At most ${MAX_IMAGES} photos` }, { status: 400 });
    if (files.some((f) => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_IMAGE_BYTES)) return Response.json({ error: "Photos must be JPEG/PNG/WebP under 4 MB" }, { status: 400 });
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
}
