import { en } from "./en";
import { hi } from "./hi";

/**
 * UI strings for the owner-facing app. One file per language; adding a language = one file
 * with the same keys (TypeScript enforces that) + an entry in LANGUAGES.
 */
export type Lang = "en" | "hi";
export type Strings = typeof en;

const DICTS: Record<Lang, Strings> = { en, hi };

export const LANGUAGES: { code: Lang; label: string; native: string }[] = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिंदी" },
];

export function strings(lang: Lang | undefined): Strings {
  return DICTS[lang ?? "en"] ?? en;
}
