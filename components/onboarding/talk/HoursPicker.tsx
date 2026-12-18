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
export function HoursPicker({
  lang,
  initial,
  onSave,
  disabled,
  agent = "talk.hours",
  saveLabel,
}: {
  lang: Lang;
  initial?: Hours;
  onSave: (h: Hours) => void;
  disabled?: boolean;
  /** data-agent prefix, so the co-pilot can drive each day's controls. */
  agent?: string;
  saveLabel?: string;
}) {
  const t = strings(lang).talk.hours;
  const [hours, setHours] = useState<Hours>(initial ?? defaultHours());

  const setAll = (open: string, close: string, sundayClosed: boolean) =>
    setHours(Object.fromEntries(DAYS.map((d) => [d, d === "sun" && sundayClosed ? { closed: true } : { open, close, closed: false }])) as Hours);
  const first = DAYS.map((d) => hours[d]).find((h) => !h.closed) ?? { open: "10:00", close: "20:00" };
  const update = (d: Day, patch: Partial<Hours[Day]>) => setHours((h) => ({ ...h, [d]: { ...h[d], ...patch } }));

  return (
    <div className="space-y-4" data-agent={agent}>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setAll(first.open ?? "10:00", first.close ?? "20:00", false)} className="btn btn-secondary btn-sm">
          {t.sameEveryDay}
        </button>
        <button type="button" onClick={() => setAll(first.open ?? "10:00", first.close ?? "20:00", true)} className="btn btn-secondary btn-sm">
          {t.closedSunday}
        </button>
      </div>
      <ul className="card divide-y divide-line">
        {DAYS.map((d) => {
          const h = hours[d];
          return (
            <li key={d} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="w-12 font-semibold">{DAY_SHORT[lang][d]}</span>
              <button
                type="button"
                onClick={() => update(d, h.closed ? { closed: false, open: h.open ?? first.open, close: h.close ?? first.close } : { closed: true })}
                className={`badge !h-7 !px-2.5 !text-sm ${h.closed ? "" : "badge-brand"}`}
                aria-pressed={!h.closed}
                data-agent={`${agent}.${d}.toggle`}
              >
                {h.closed ? t.closed : t.open}
              </button>
              {!h.closed && (
                <span className="flex items-center gap-2 text-sm text-app-muted">
                  {t.from}
                  <TimeSelect lang={lang} value={h.open ?? ""} onChange={(v) => update(d, { open: v })} label={`${DAY_SHORT[lang][d]} ${t.from}`} agent={`${agent}.${d}.open`} />
                  {t.to}
                  <TimeSelect lang={lang} value={h.close ?? ""} onChange={(v) => update(d, { close: v })} label={`${DAY_SHORT[lang][d]} ${t.to}`} agent={`${agent}.${d}.close`} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" disabled={disabled} onClick={() => onSave(hours)} className="btn btn-primary btn-lg btn-block" data-agent={`${agent}.save`}>
        {saveLabel ?? t.save}
      </button>
    </div>
  );
}

/** "12:00" → "12 noon" / "दोपहर 12". Words instead of a clock widget, so noon and midnight can't be mixed up. */
export function timeLabel(hhmm: string, lang: Lang): string {
  const [h, m] = hhmm.split(":").map(Number);
  const mm = m ? `:${String(m).padStart(2, "0")}` : "";
  const h12 = h % 12 || 12;
  if (lang === "hi") {
    const part = h < 4 ? "रात" : h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात";
    return `${part} ${h12}${mm}`;
  }
  if (h === 12 && !m) return "12 noon";
  if (h === 0 && !m) return "12 midnight";
  return `${h12}${mm} ${h < 12 ? "am" : "pm"}`;
}

/** Every half hour, starting at 5 am so the usual opening times are near the top. */
const SLOTS = Array.from({ length: 48 }, (_, i) => (i + 10) % 48).map((i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

function TimeSelect({ lang, value, onChange, label, agent }: { lang: Lang; value: string; onChange: (v: string) => void; label: string; agent?: string }) {
  const options = value && !SLOTS.includes(value) ? [value, ...SLOTS] : SLOTS;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} data-agent={agent} className="input !h-9 !w-auto !px-2 text-[0.9375rem]">
      {options.map((v) => (
        <option key={v} value={v}>
          {timeLabel(v, lang)}
        </option>
      ))}
    </select>
  );
}
