"use client";

import { PhotoButton } from "@/components/photos/PhotoButton";
import { strings, type Lang } from "@/lib/i18n";

export type ItemRowValue = { name: string; price?: string; note?: string; aiNote?: boolean; photo?: string; featured?: boolean };

/**
 * One item in the owner's menu: bestseller star, name, price, photo, description, order.
 * Shared by the onboarding menu step and the dashboard, so both behave the same.
 * With `agent` set (dashboard), fields carry data-agent names the co-pilot can drive.
 */
export function ItemRow({
  item,
  lang,
  businessId,
  onChange,
  onRemove,
  onMove,
  first,
  last,
  agent,
}: {
  item: ItemRowValue;
  lang: Lang;
  businessId: string;
  onChange: (patch: Partial<ItemRowValue>) => void;
  onRemove: () => void;
  onMove: (by: -1 | 1) => void;
  first: boolean;
  last: boolean;
  agent?: { prefix: string; id: string };
}) {
  const t = strings(lang).menu;
  const a = (field: string) => (agent ? `${agent.prefix}.${field}.${agent.id}` : undefined);
  const arrow = "grid h-9 w-9 place-items-center rounded-lg text-lg text-app-muted hover:bg-line/50 hover:text-app-ink disabled:opacity-25 disabled:hover:bg-transparent";

  return (
    <li className="rounded-2xl border-2 border-line bg-card p-3">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChange({ featured: !item.featured })}
          aria-pressed={!!item.featured}
          aria-label={t.bestseller}
          title={t.bestseller}
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl ${item.featured ? "bg-amber-100 text-amber-500" : "text-line hover:text-amber-400"}`}
        >
          ★
        </button>
        <input value={item.name} onChange={(e) => onChange({ name: e.target.value })} aria-label={t.name} placeholder={t.name} data-agent={a("name")} className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2 text-lg font-medium outline-none focus:border-brand" />
        <input value={item.price ?? ""} onChange={(e) => onChange({ price: e.target.value })} aria-label={t.price} placeholder={t.pricePlaceholder} data-agent={a("price")} className="w-28 rounded-xl border border-line px-3 py-2 text-lg outline-none focus:border-brand sm:w-36" />
        <button type="button" onClick={onRemove} aria-label={`${t.remove} ${item.name}`} title={t.remove} data-agent={a("remove")} className="grid h-12 w-10 shrink-0 place-items-center rounded-xl text-xl text-app-muted hover:bg-red-50 hover:text-red-700">
          ×
        </button>
      </div>
      <div className="mt-2 flex items-start gap-2">
        <PhotoButton variant="thumb" businessId={businessId} lang={lang} has={!!item.photo} src={item.photo} label={item.name} onPhoto={(url) => onChange({ photo: url ?? undefined })} agent={a("photo")} />
        <div className="min-w-0 flex-1">
          <input
            value={item.note ?? ""}
            onChange={(e) => onChange({ note: e.target.value, aiNote: false })}
            aria-label={t.note}
            placeholder={t.note}
            data-agent={a("note")}
            className="w-full rounded-xl border border-transparent px-3 py-2.5 text-app-muted outline-none hover:border-line focus:border-brand"
          />
          {item.aiNote && item.note && <p className="px-3 text-xs text-app-muted">{t.aiNote}</p>}
        </div>
        <div className="flex shrink-0">
          <button type="button" onClick={() => onMove(-1)} disabled={first} aria-label={`${t.moveUp}: ${item.name}`} title={t.moveUp} className={arrow}>
            ↑
          </button>
          <button type="button" onClick={() => onMove(1)} disabled={last} aria-label={`${t.moveDown}: ${item.name}`} title={t.moveDown} className={arrow}>
            ↓
          </button>
        </div>
      </div>
    </li>
  );
}

