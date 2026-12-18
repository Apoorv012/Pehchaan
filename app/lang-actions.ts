"use server";

import { asLang, saveLang } from "@/lib/i18n/server";

/** The header's language switch. Setting the cookie re-renders the page in the new language. */
export async function setLanguage(formData: FormData) {
  const lang = asLang(formData.get("lang"));
  if (lang) await saveLang(lang);
}
