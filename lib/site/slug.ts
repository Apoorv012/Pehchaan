/**
 * Web addresses people can say out loud: "Sharma Sweets, Jaipur" → "sharma-sweets".
 * Names written only in Devanagari have no Latin letters to use, so they fall back to the city, then "shop".
 */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // accents
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Candidates in order of preference; the caller takes the first one nobody else has. */
export function slugCandidates(name: string | undefined, city: string | undefined, suffix: string): string[] {
  const n = slugify(name ?? "");
  const c = slugify(city ?? "");
  const base = n || (c ? `shop-${c}` : "shop");
  const out = [base];
  if (n && c && !n.includes(c)) out.push(`${n}-${c}`);
  for (let i = 2; i <= 9; i++) out.push(`${base}-${i}`);
  out.push(`${base}-${suffix}`); // always free: the business id is unique
  return [...new Set(out)];
}
