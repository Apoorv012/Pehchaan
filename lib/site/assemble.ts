import { z } from "zod";
import { LAYOUTS, SECTION_ORDER, type Layout, type Section, type SectionType, type SiteDoc } from "./schema";

/**
 * Pick-and-merge. The owner starts from one version (base), then per section may take the words
 * from another version and any layout, or hide it; colours & fonts come from any version.
 * Assembly is plain code, so what they see while choosing is exactly what gets saved.
 */

export const SectionPickSchema = z.object({ from: z.number().int().min(0).max(2), layout: z.enum(LAYOUTS), hidden: z.boolean().optional() });
export const PicksSchema = z.object({
  base: z.number().int().min(0).max(2).optional(),
  theme: z.number().int().min(0).max(2).optional(),
  sections: z.partialRecord(z.enum(SECTION_ORDER as [SectionType, ...SectionType[]]), SectionPickSchema).optional(),
});
export type Picks = z.infer<typeof PicksSchema>;
export type SectionPick = z.infer<typeof SectionPickSchema>;

const find = (doc: SiteDoc | undefined, type: SectionType) => doc?.sections.find((s) => s.type === type);

/** The section the owner currently has for this type (before hiding), and where it came from. */
export function currentPick(versions: SiteDoc[], picks: Picks, type: SectionType): SectionPick | null {
  const base = picks.base ?? 0;
  const p = picks.sections?.[type];
  if (p) return p;
  const s = find(versions[base], type);
  return s ? { from: base, layout: s.layout } : null;
}

export function assemble(versions: SiteDoc[], picks: Picks): SiteDoc | null {
  const base = versions[picks.base ?? 0];
  if (!base) return null;
  const theme = versions[picks.theme ?? picks.base ?? 0]?.theme ?? base.theme;
  const sections: Section[] = [];
  for (const type of SECTION_ORDER) {
    const pick = currentPick(versions, picks, type);
    if (!pick || pick.hidden) continue;
    const src = find(versions[pick.from], type) ?? find(base, type);
    if (src) sections.push({ ...src, layout: pick.layout } as Section);
  }
  return { direction: base.direction, theme, sections };
}

/** Every alternative for one part of the site: each version's words × each layout. */
export function alternatives(versions: SiteDoc[], type: SectionType): { from: number; layout: Layout; section: Section }[] {
  const out: { from: number; layout: Layout; section: Section }[] = [];
  versions.forEach((v, from) => {
    const s = find(v, type);
    if (!s) return;
    // The footer only has two distinct layouts.
    for (const layout of type === "footer" ? (["A", "B"] as const) : LAYOUTS) out.push({ from, layout, section: { ...s, layout } as Section });
  });
  return out;
}

/** Section types the merged site can show (present in any version), in page order. */
export const availableTypes = (versions: SiteDoc[]) => SECTION_ORDER.filter((t) => versions.some((v) => find(v, t)));
