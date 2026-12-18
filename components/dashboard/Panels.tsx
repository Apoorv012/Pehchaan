"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { saveDetails, saveHours, saveOfferings, setSectionVisible, type SaveResult } from "@/app/dashboard/actions";
import { setItemPhoto, setShopPhoto } from "@/app/photo-actions";
import { ItemRow } from "@/components/menu/ItemRow";
import { moved } from "@/lib/list";
import { PhotoButton } from "@/components/photos/PhotoButton";
import { MAX_SHOP_PHOTOS } from "@/lib/photos";
import { HoursPicker } from "@/components/onboarding/talk/HoursPicker";
import { inputClass, Toggle } from "@/components/onboarding/Field";
import { TOGGLE_SECTIONS } from "@/lib/copilot/actions";
import { strings, type Lang } from "@/lib/i18n";
import type { BusinessProfile, Offering } from "@/lib/profile/schema";
import type { SiteDoc } from "@/lib/site/schema";

export type OnSaved = (r: SaveResult) => void;

function SaveButton({ lang, pending, agent }: { lang: Lang; pending: boolean; agent: string }) {
  const t = strings(lang).dash;
  return (
    <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-app-bg/90 px-5 py-4 backdrop-blur-md sm:-mx-6 sm:px-6">
      <button type="submit" disabled={pending} data-agent={agent} className="btn btn-primary btn-lg btn-block">
        {pending ? t.saving : t.save}
      </button>
    </div>
  );
}

function Labeled({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="mt-2 block">{children}</span>
      {error && <span role="alert" className="mt-1.5 block text-sm font-medium text-[#c81e3a]">{error}</span>}
    </label>
  );
}

// ---------------------------------------------------------------------------

export function DetailsPanel({ id, lang, profile, onSaved }: { id: string; lang: Lang; profile: BusinessProfile; onSaved: OnSaved }) {
  const t = strings(lang).dash.details;
  const strip = (s?: string) => (s ?? "").replace(/^\+91\s?/, "");
  const [v, setV] = useState({
    name: profile.name ?? "",
    ownerName: profile.ownerName ?? "",
    showOwnerName: profile.showOwnerName !== false,
    phone: strip(profile.phone),
    whatsapp: strip(profile.whatsapp),
    address: profile.address ?? "",
    city: profile.city ?? "",
    landmark: profile.landmark ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const err = (k: string) => (errors[k] ? (errors[k] === "phone" ? t.badPhone : t.required) : undefined);

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveDetails(id, v);
          setErrors(r.ok ? {} : r.errors);
          onSaved(r);
        });
      }}
    >
      <Labeled label={t.name} error={err("name")}>
        <input value={v.name} onChange={set("name")} data-agent="dash.details.name" className={inputClass(!!errors.name)} />
      </Labeled>
      <Labeled label={t.ownerName}>
        <input value={v.ownerName} onChange={set("ownerName")} data-agent="dash.details.ownerName" className={inputClass()} />
      </Labeled>
      <Toggle key={String(v.showOwnerName)} name="showOwnerName" label={t.showOwnerName} defaultChecked={v.showOwnerName} onChange={(on) => setV((x) => ({ ...x, showOwnerName: on }))} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Labeled label={t.phone} error={err("phone")}>
          <input value={v.phone} onChange={set("phone")} inputMode="tel" data-agent="dash.details.phone" className={inputClass(!!errors.phone)} />
        </Labeled>
        <Labeled label={t.whatsapp} error={err("whatsapp")}>
          <input value={v.whatsapp} onChange={set("whatsapp")} inputMode="tel" data-agent="dash.details.whatsapp" className={inputClass(!!errors.whatsapp)} />
        </Labeled>
      </div>
      <Labeled label={t.address} error={err("address")}>
        <textarea value={v.address} onChange={set("address")} rows={2} data-agent="dash.details.address" className={inputClass(!!errors.address)} />
      </Labeled>
      <div className="grid gap-5 sm:grid-cols-2">
        <Labeled label={t.city} error={err("city")}>
          <input value={v.city} onChange={set("city")} data-agent="dash.details.city" className={inputClass(!!errors.city)} />
        </Labeled>
        <Labeled label={t.landmark}>
          <input value={v.landmark} onChange={set("landmark")} data-agent="dash.details.landmark" className={inputClass()} />
        </Labeled>
      </div>
      <SaveButton lang={lang} pending={pending} agent="dash.details.save" />
    </form>
  );
}

// ---------------------------------------------------------------------------

let newRow = 0;

export function MenuPanel({ id, lang, offerings, onSaved }: { id: string; lang: Lang; offerings: Offering[]; onSaved: OnSaved }) {
  const t = strings(lang).dash.menu;
  const [rows, setRows] = useState<Offering[]>(offerings);
  const [pending, start] = useTransition();
  const update = (rid: string, patch: Partial<Offering>) => setRows((rs) => rs.map((r) => (r.id === rid ? { ...r, ...patch } : r)));

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => onSaved(await saveOfferings(id, rows)));
      }}
    >
      <p className="text-app-muted">{t.hint}</p>
      {rows.length === 0 && <p className="text-app-muted">{t.empty}</p>}
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <ItemRow
            key={r.id}
            item={r}
            lang={lang}
            businessId={id}
            onChange={(patch) => update(r.id, patch)}
            onRemove={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
            onMove={(by) => setRows((rs) => moved(rs, i, by))}
            first={i === 0}
            last={i === rows.length - 1}
            agent={{ prefix: "dash.menu", id: r.id }}
          />
        ))}
      </ul>
      <button type="button" onClick={() => setRows((rs) => [...rs, { id: `new-${++newRow}`, name: "" }])} data-agent="dash.menu.add" className="btn btn-secondary border-dashed">
        + {t.add}
      </button>
      <SaveButton lang={lang} pending={pending} agent="dash.menu.save" />
    </form>
  );
}

// ---------------------------------------------------------------------------

export function HoursPanel({ id, lang, profile, onSaved }: { id: string; lang: Lang; profile: BusinessProfile; onSaved: OnSaved }) {
  const t = strings(lang).dash.hours;
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      <p className="text-app-muted">{t.hint}</p>
      <HoursPicker lang={lang} initial={profile.hours} agent="dash.hours" saveLabel={pending ? strings(lang).dash.saving : t.save} disabled={pending} onSave={(h) => start(async () => onSaved(await saveHours(id, h)))} />
    </div>
  );
}

// ---------------------------------------------------------------------------

export function WebsitePanel({ id, lang, site, onSaved }: { id: string; lang: Lang; site?: SiteDoc; onSaved: OnSaved }) {
  const t = strings(lang).dash.website;
  const [pending, start] = useTransition();
  const [hidden, setHidden] = useState(() => new Set(site?.sections.filter((s) => s.hidden).map((s) => s.type)));
  const present = TOGGLE_SECTIONS.filter((type) => site?.sections.some((s) => s.type === type));
  const e = strings(lang).edit;
  return (
    <div className="space-y-4">
      <Link href={`/dashboard/${id}/edit`} className="card card-pad card-link flex items-center gap-4 !border-brand/40 bg-brand-soft hover:!border-brand" data-agent="dash.website.edit">
        <span className="icon-tile bg-card">✎</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-brand">{e.open}</span>
          <span className="mt-0.5 block text-sm text-app-muted">{e.openHint}</span>
        </span>
        <span aria-hidden className="text-brand">→</span>
      </Link>
      <p className="text-app-muted">{t.hint}</p>
      <ul className="card divide-y divide-line">
        {present.map((type) => {
          const on = !hidden.has(type);
          return (
            <li key={type} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <span className="font-medium">{t.sections[type]}</span>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                disabled={pending}
                data-agent={`dash.site.${type}`}
                onClick={() =>
                  start(async () => {
                    setHidden((h) => {
                      const n = new Set(h);
                      if (on) n.add(type);
                      else n.delete(type);
                      return n;
                    });
                    onSaved(await setSectionVisible(id, type, !on));
                  })
                }
                className="flex items-center gap-3"
              >
                <span className={`text-sm ${on ? "text-app-ink" : "text-app-muted"}`}>{on ? t.shown : t.hidden}</span>
                <span className={`relative h-6 w-10 rounded-full transition ${on ? "bg-brand" : "bg-line-strong"}`}>
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition ${on ? "left-[1.125rem]" : "left-0.5"}`} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function PhotosPanel({ id, lang, profile, onSaved }: { id: string; lang: Lang; profile: BusinessProfile; onSaved: OnSaved }) {
  const t = strings(lang).photos;
  const [shop, setShop] = useState<string[]>(profile.photos);
  const [items, setItems] = useState<Offering[]>(profile.offerings);
  const galleryCount = Math.min(MAX_SHOP_PHOTOS - 2, Math.max(2, shop.slice(2).filter(Boolean).length + 1));
  const slots = [
    { slot: 0, label: t.slots.main },
    { slot: 1, label: t.slots.story },
    ...Array.from({ length: galleryCount }, (_, j) => ({ slot: 2 + j, label: t.slots.gallery(j + 1) })),
  ];

  const setShopSlot = async (slot: number, url: string | null) => {
    const r = await setShopPhoto(id, slot, url);
    if (r.ok && r.photos) setShop(r.photos);
    onSaved(r.ok ? { ok: true } : { ok: false, errors: { photo: "failed" } });
  };
  const setItem = async (itemId: string, url: string | null) => {
    const r = await setItemPhoto(id, itemId, url);
    if (r.ok) setItems((xs) => xs.map((o) => (o.id === itemId ? { ...o, photo: url ?? undefined } : o)));
    onSaved(r.ok ? { ok: true } : { ok: false, errors: { photo: "failed" } });
  };

  return (
    <div className="space-y-10">
      <p className="text-lg text-app-muted">{t.hint}</p>
      <section>
        <h2 className="text-lg font-semibold">{t.shop}</h2>
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {slots.map(({ slot, label }) => (
            <li key={slot}>
              <PhotoButton variant="tile" businessId={id} lang={lang} has={!!shop[slot]} src={shop[slot]} label={label} onPhoto={(url) => setShopSlot(slot, url)} agent={`dash.photos.shop.${slot}`} />
            </li>
          ))}
        </ul>
      </section>
      {items.length > 0 && (
        <section>
          <h2 className="text-xl font-semibold">{t.items}</h2>
          <p className="mt-1 text-app-muted">{t.itemsHint}</p>
          <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {items.map((o) => (
              <li key={o.id}>
                <PhotoButton variant="tile" businessId={id} lang={lang} has={!!o.photo} src={o.photo} label={o.name} onPhoto={(url) => setItem(o.id, url)} agent={`dash.photos.item.${o.id}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
