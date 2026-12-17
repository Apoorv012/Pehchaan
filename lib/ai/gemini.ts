import "server-only";
import { GoogleGenAI, type Part } from "@google/genai";
import { z } from "zod";

/**
 * One wrapper for every model call. Callers describe the output with zod; we ask Gemini
 * for JSON matching that schema, validate it, and give the model one chance to repair
 * invalid output. Anything else (no key, timeout, API error, still invalid) throws AiUnavailable,
 * and the caller uses its scripted / template fallback. The product never dead-ends on the AI.
 *
 * Model: gemini-3.5-flash-lite by default. Measured 16 Dec 2026 on this key: ~1–3 s with valid JSON,
 * while gemini-3.8-flash took minutes and the 2.5 models are closed to new keys.
 */

export class AiUnavailable extends Error {
  constructor(
    message: string,
    readonly reason: "no-key" | "timeout" | "api-error" | "invalid-output",
  ) {
    super(message);
  }
}

export const aiEnabled = () => Boolean(process.env.GEMINI_API_KEY);
export const aiModel = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
/** Tried once when the main model stays overloaded after retries. Measured ~4 s for small JSON. */
export const aiFallbackModel = () => process.env.GEMINI_FALLBACK_MODEL || "gemini-3.1-flash-lite";

let client: GoogleGenAI | null = null;
function ai(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) throw new AiUnavailable("GEMINI_API_KEY is not set", "no-key");
  return (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));
}

export type ImageInput = { mimeType: string; data: string }; // base64, no data: prefix

export type GenerateJsonOptions<T extends z.ZodType> = {
  schema: T;
  system?: string;
  prompt: string;
  images?: ImageInput[];
  model?: string;
  timeoutMs?: number;
  temperature?: number;
};

/**
 * Constraints Gemini's constrained decoding can't serve at scale ("schema produces a constraint that has
 * too many states"): array/string length limits, numeric bounds, regex patterns. We drop them from what
 * Gemini sees; the zod schema still enforces them on the output, and violations go through the repair round.
 */
const UNSERVABLE = new Set(["maxItems", "minItems", "maxLength", "minLength", "pattern", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "format"]);

function stripUnservable(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripUnservable);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node as Record<string, unknown>)
      .filter(([k]) => !UNSERVABLE.has(k))
      .map(([k, v]) => [k, k === "properties" || k === "$defs" ? Object.fromEntries(Object.entries(v as object).map(([p, s]) => [p, stripUnservable(s)])) : stripUnservable(v)]),
  );
}

/** JSON Schema for Gemini's responseJsonSchema. Drops keys it doesn't accept. */
export function toGeminiSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" }) as Record<string, unknown>;
  delete json.$schema;
  return stripUnservable(json) as Record<string, unknown>;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new Error("aborted"))), { once: true });
  });

/** Overloaded (503) or rate-limited (429): worth a couple of quick retries before falling back. */
const isTransient = (e: unknown) => /"code":\s*(503|429)|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand/i.test(String((e as Error)?.message ?? e));

async function callOnce(opts: GenerateJsonOptions<z.ZodType>, contents: Part[], signal: AbortSignal): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await callModel(opts, contents, signal);
    } catch (e) {
      if (!isTransient(e) || signal.aborted) throw e;
      if (attempt < 2) {
        await sleep(700 * 2 ** attempt + Math.random() * 400, signal);
        continue;
      }
      // Still overloaded: one try on a different model before giving up to the fallback.
      const other = aiFallbackModel();
      if (other && other !== (opts.model ?? aiModel())) return callModel({ ...opts, model: other }, contents, signal);
      throw e;
    }
  }
}

async function callModel(opts: GenerateJsonOptions<z.ZodType>, contents: Part[], signal: AbortSignal): Promise<string> {
  const res = await ai().models.generateContent({
    model: opts.model ?? aiModel(),
    contents: [{ role: "user", parts: contents }],
    config: {
      systemInstruction: opts.system,
      temperature: opts.temperature ?? 0.4,
      responseMimeType: "application/json",
      responseJsonSchema: toGeminiSchema(opts.schema),
      abortSignal: signal,
    },
  });
  return res.text ?? "";
}

function parseJson(text: string): unknown {
  // Models occasionally wrap JSON in a code fence despite the mime type.
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
  return JSON.parse(cleaned);
}

export async function generateJson<T extends z.ZodType>(opts: GenerateJsonOptions<T>): Promise<z.infer<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000);
  const parts: Part[] = [{ text: opts.prompt }, ...(opts.images ?? []).map((img) => ({ inlineData: img }))];
  try {
    let text = await callOnce(opts, parts, controller.signal);
    for (let attempt = 0; attempt < 2; attempt++) {
      let issue: string;
      try {
        const parsed = opts.schema.safeParse(parseJson(text));
        if (parsed.success) return parsed.data;
        issue = z.prettifyError(parsed.error);
      } catch (e) {
        issue = `Not valid JSON: ${(e as Error).message}`;
      }
      if (attempt === 1) throw new AiUnavailable(`Model output failed validation: ${issue}`, "invalid-output");
      // One repair round: show the model its output and what was wrong with it.
      text = await callOnce(
        opts,
        [...parts, { text: `Your previous answer was:\n${text}\n\nIt was invalid:\n${issue}\n\nReturn corrected JSON only.` }],
        controller.signal,
      );
    }
    throw new AiUnavailable("unreachable", "invalid-output");
  } catch (e) {
    if (e instanceof AiUnavailable) throw e;
    if (controller.signal.aborted) throw new AiUnavailable(`Gemini timed out after ${opts.timeoutMs ?? 20_000} ms`, "timeout");
    throw new AiUnavailable(`Gemini call failed: ${(e as Error).message}`, "api-error");
  } finally {
    clearTimeout(timer);
  }
}

/** Run an AI step, or the fallback if the AI isn't available. Logs why, so the demo is debuggable. */
export async function withFallback<T>(label: string, run: () => Promise<T>, fallback: () => T | Promise<T>): Promise<{ value: T; usedAi: boolean }> {
  if (!aiEnabled()) return { value: await fallback(), usedAi: false };
  try {
    return { value: await run(), usedAi: true };
  } catch (e) {
    console.warn(`[ai] ${label}: falling back (${e instanceof AiUnavailable ? e.reason : "error"}): ${(e as Error).message}`);
    return { value: await fallback(), usedAi: false };
  }
}
