"use client";

import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import { strings } from "@/lib/i18n";
import { DAYS, defaultHours, type Day, type Hours } from "@/lib/profile/schema";

const DAY_SHORT: Record<Lang, Record<Day, string>> = {
  en: { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" },
  hi: { mon: "सोम", tue: "मंगल", wed: "बुध", thu: "गुरु", fri: "शुक्र", sat: "शनि", sun: "रवि" },
};

/** Opening hours without typing: two presets for the common cases, then per-day tweaks. */
export function HoursPicker({ lang, initial, onSave, disabled }: { lang: Lang; initial?: Hours; onSave: (h: Hours) => void; disabled?: boolean }) {
  const t = strings(lang).talk.hours;
  const [hours, setHours] = useState<Hours>(initial ?? defaultHours());

  const setAll = (open: string, close: string, sundayClosed: boolean) =>
    setHours(Object.fromEntries(DAYS.map((d) => [d, d === "sun" && sundayClosed ? { closed: true } : { open, close, closed: false }])) as Hours);
  const first = DAYS.map((d) => hours[d]).find((h) => !h.closed) ?? { open: "10:00", close: "20:00" };
  const update = (d: Day, patch: Partial<Hours[Day]>) => setHours((h) => ({ ...h, [d]: { ...h[d], ...patch } }));

  return (
    <div className="space-y-4" data-agent="talk.hours">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setAll(first.open ?? "10:00", first.close ?? "20:00", false)} className="rounded-full border-2 border-line bg-card px-4 py-2 font-medium hover:border-brand">
          {t.sameEveryDay}
        </button>
        <button type="button" onClick={() => setAll(first.open ?? "10:00", first.close ?? "20:00", true)} className="rounded-full border-2 border-line bg-card px-4 py-2 font-medium hover:border-brand">
          {t.closedSunday}
        </button>
      </div>
      <ul className="divide-y divide-line rounded-2xl border-2 border-line bg-card">
        {DAYS.map((d) => {
          const h = hours[d];
          return (
            <li key={d} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="w-12 font-semibold">{DAY_SHORT[lang][d]}</span>
              <button
                type="button"
                onClick={() => update(d, h.closed ? { closed: false, open: h.open ?? first.open, close: h.close ?? first.close } : { closed: true })}
                className={`rounded-full px-3 py-1 text-sm font-semibold ${h.closed ? "bg-line text-app-muted" : "bg-brand/10 text-brand"}`}
                aria-pressed={!h.closed}
              >
                {h.closed ? t.closed : t.open}
              </button>
              {!h.closed && (
                <span className="flex items-center gap-2 text-sm text-app-muted">
                  {t.from}
                  <input type="time" value={h.open ?? ""} onChange={(e) => update(d, { open: e.target.value })} className="rounded-lg border border-line px-2 py-1 text-base text-app-ink" />
                  {t.to}
                  <input type="time" value={h.close ?? ""} onChange={(e) => update(d, { close: e.target.value })} className="rounded-lg border border-line px-2 py-1 text-base text-app-ink" />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" disabled={disabled} onClick={() => onSave(hours)} className="w-full rounded-full bg-brand px-6 py-3.5 text-lg font-semibold text-white disabled:opacity-60" data-agent="talk.hours.save">
        {t.save}
      </button>
    </div>
  );
}
