import library from "@/inspiration/library.json";
import type { CategoryKey } from "@/lib/profile/schema";
import type { Traits } from "./brief";

/** The inspiration library: real sites captured once, with pre-analysed traits. See scripts/*-inspiration.ts. */
export type LibraryItem = { id: string; url: string /* "" for design shots */; host: string; categories: string[]; image: string; traits: Traits };

export const LIBRARY: LibraryItem[] = (library as { items: LibraryItem[] }).items;

/** Most relevant first: same kind of business, then the rest (so owners can still find a look they love elsewhere). */
export function libraryFor(category?: CategoryKey): LibraryItem[] {
  if (!category) return LIBRARY;
  const score = (i: LibraryItem) => (i.categories.includes(category) ? 0 : 1);
  return [...LIBRARY].sort((a, b) => score(a) - score(b));
}

export const libraryTraits = (ids: string[]): Traits[] => ids.map((id) => LIBRARY.find((i) => i.id === id)?.traits).filter((t): t is Traits => !!t);
