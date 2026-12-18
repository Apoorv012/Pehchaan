import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Lang } from "./index";

/** The app's language (not a website's): one choice per browser, made with the switch in the header. */
export const LANG_COOKIE = "pehchaan_lang";

export const asLang = (v: unknown): Lang | undefined => (v === "en" || v === "hi" ? v : undefined);

/** The chosen language, else `fallback` (e.g. the language the owner started their website in), else English. */
export async function uiLang(fallback?: Lang): Promise<Lang> {
  await connection();
  return asLang((await cookies()).get(LANG_COOKIE)?.value) ?? fallback ?? "en";
}

/** Only from a server action or route handler. */
export async function saveLang(lang: Lang) {
  (await cookies()).set(LANG_COOKIE, lang, { sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}
