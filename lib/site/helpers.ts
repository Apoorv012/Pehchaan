import { DAYS, type BusinessProfile, type Day, type DayHours } from "@/lib/profile/schema";
import type { Cta } from "./schema";

export const digits = (s?: string) => (s ?? "").replace(/[^\d]/g, "");

export function ctaHref(cta: Cta, p: BusinessProfile): string {
  switch (cta.action) {
    case "whatsapp": {
      const msg = encodeURIComponent(`Hi ${p.name ?? ""}, I found you on your website.`);
      return `https://wa.me/${digits(p.whatsapp ?? p.phone)}?text=${msg}`;
    }
    case "call":
      return `tel:${(p.phone ?? "").replace(/\s/g, "")}`;
    case "directions":
      return mapsUrl(p);
    case "offerings":
      return "#offerings";
  }
}

export function mapsUrl(p: BusinessProfile): string {
  const q = [p.name, p.address].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export const DAY_LABEL: Record<Day, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

export function fmtTime(t?: string): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
}

const HOURS_TEXT = {
  en: { closed: "Closed", day: DAY_LABEL, short: { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" } as Record<Day, string> },
  hi: {
    closed: "बंद",
    day: { mon: "सोमवार", tue: "मंगलवार", wed: "बुधवार", thu: "गुरुवार", fri: "शुक्रवार", sat: "शनिवार", sun: "रविवार" } as Record<Day, string>,
    short: { mon: "सोम", tue: "मंगल", wed: "बुध", thu: "गुरु", fri: "शुक्र", sat: "शनि", sun: "रवि" } as Record<Day, string>,
  },
};

export function fmtDay(d?: DayHours, lang: "en" | "hi" = "en"): string {
  if (!d || d.closed) return HOURS_TEXT[lang].closed;
  return `${fmtTime(d.open)} – ${fmtTime(d.close)}`;
}

/** Group consecutive days with identical hours: "Mon – Fri: 8 am – 10 pm". */
export function groupedHours(p: BusinessProfile, lang: "en" | "hi" = "en"): { label: string; value: string; closed: boolean }[] {
  if (!p.hours) return [];
  const txt = HOURS_TEXT[lang];
  const rows: { days: Day[]; value: string; closed: boolean }[] = [];
  for (const d of DAYS) {
    const h = p.hours[d];
    const value = fmtDay(h, lang);
    const last = rows[rows.length - 1];
    if (last && last.value === value) last.days.push(d);
    else rows.push({ days: [d], value, closed: !h || h.closed });
  }
  return rows.map((r) => ({
    label: r.days.length === 1 ? txt.day[r.days[0]] : `${txt.short[r.days[0]]} – ${txt.short[r.days[r.days.length - 1]]}`,
    value: r.value,
    closed: r.closed,
  }));
}

export function initials(name?: string): string {
  return (name ?? "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

/** Offerings in display order: featured first. */
/** Items in the order the owner put them in (they can move items up and down). */
export function orderedOfferings(p: BusinessProfile) {
  return p.offerings;
}

/** One item to spotlight: the first bestseller, else the first item; then everything else in order. */
export function spotlight(p: BusinessProfile) {
  const first = p.offerings.find((o) => o.featured) ?? p.offerings[0];
  return { first, rest: p.offerings.filter((o) => o !== first) };
}
