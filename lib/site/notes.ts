import type { BusinessProfile, Offering } from "@/lib/profile/schema";
import type { SiteDoc } from "./schema";
import { resolveText } from "./tokens";

/**
 * Item descriptions live in one place: the item's note in the profile, which the owner sees and edits
 * in the menu. While choosing, each version may carry its own AI-written lines. When the owner settles
 * on one, its lines move into the notes the owner left empty (marked aiNote), and the site keeps none.
 * The owner's own note is never overwritten.
 */
export function moveDescriptionsToNotes(doc: SiteDoc, p: BusinessProfile): { doc: SiteDoc; offerings: Offering[]; moved: number } {
  const section = doc.sections.find((s) => s.type === "offerings");
  const descriptions: Record<string, string> = section?.type === "offerings" ? (section.content.descriptions ?? {}) : {};
  let moved = 0;
  const offerings = p.offerings.map((o) => {
    const line = descriptions[o.id]?.trim();
    if (o.note?.trim() || !line) return o;
    moved++;
    return { ...o, note: resolveText(line, p), aiNote: true };
  });
  const sections = doc.sections.map((s) => (s.type === "offerings" ? { ...s, content: { ...s.content, descriptions: {} } } : s));
  return { doc: { ...doc, sections } as SiteDoc, offerings, moved };
}
