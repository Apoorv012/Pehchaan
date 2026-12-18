import { strings, type Lang } from "@/lib/i18n";
import type { CheckItem } from "@/lib/site/checks";

/** One plain sentence per check, so the owner can see what "the AI checked it" actually means. */
export function checkLine(item: CheckItem, lang: Lang): string {
  const all = strings(lang).review.items;
  const n = item.count ?? 0;
  switch (item.key) {
    case "tone":
      return item.status === "fixed" ? all.tone.fixed(n) : item.status === "warn" ? all.tone.warn : all.tone.ok;
    case "facts":
      return item.status === "fixed" ? all.facts.fixed(n) : item.status === "warn" ? all.facts.warn(n) : all.facts.ok;
    case "placeholders":
      return item.status === "fixed" ? all.placeholders.fixed(n) : all.placeholders.ok;
    case "length":
      return item.status === "fixed" ? all.length.fixed(n) : item.status === "warn" ? all.length.warn(n) : all.length.ok;
    case "empty":
      return item.status === "fixed" ? all.empty.fixed(n) : all.empty.ok;
    case "buttons":
      return item.status === "fixed" ? all.buttons.fixed(n) : all.buttons.ok;
    case "contrast":
      return item.status === "fixed" ? all.contrast.fixed(n) : all.contrast.ok;
    case "fonts":
      return item.status === "fixed" ? all.fonts.fixed(n) : all.fonts.ok(n);
  }
}

const MARK: Record<CheckItem["status"], { icon: string; cls: string }> = {
  ok: { icon: "✓", cls: "bg-green-100 text-green-800" },
  fixed: { icon: "✎", cls: "bg-brand/10 text-brand" },
  warn: { icon: "!", cls: "bg-amber-100 text-amber-800" },
};

export function Checklist({ items, lang }: { items: CheckItem[]; lang: Lang }) {
  const t = strings(lang).review;
  return (
    <section className="rounded-3xl border-2 border-line bg-card p-6" data-agent="review.checklist">
      <h2 className="text-xl font-semibold">{t.checkedTitle}</h2>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.key} className="flex items-start gap-3 text-base">
            <span aria-hidden className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm font-bold ${MARK[item.status].cls}`}>
              {MARK[item.status].icon}
            </span>
            <span>{checkLine(item, lang)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
