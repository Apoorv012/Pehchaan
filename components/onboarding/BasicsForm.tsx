"use client";

import { useActionState, useState } from "react";
import { saveBasics, type BasicsState } from "@/app/start/actions";
import { strings, type Lang } from "@/lib/i18n";
import { CATEGORY_KEYS, type BusinessProfile } from "@/lib/profile/schema";
import { normaliseIndianMobile, phoneProblem } from "@/lib/profile/phone";
import { Field, inputClass, Toggle } from "./Field";

const CATEGORY_ICON: Record<(typeof CATEGORY_KEYS)[number], string> = {
  sweets_bakery: "🍬",
  restaurant: "🍛",
  salon: "💇",
  clothing: "🧵",
  kirana: "🛒",
  clinic: "🩺",
  services: "🔧",
  coaching: "📚",
  other: "✨",
};

export function BasicsForm({ id, lang, profile }: { id: string; lang: Lang; profile: BusinessProfile }) {
  const t = strings(lang).basics;
  const cats = strings(lang).categories;
  const [state, action, pending] = useActionState<BasicsState, FormData>(saveBasics.bind(null, id), {});
  const v = state.values ?? {};
  const err = state.errors ?? {};
  // Initial values: what they typed last submit, else what's saved.
  const init = (k: keyof BusinessProfile & string) => v[k] ?? (profile[k] as string | undefined) ?? "";
  const [category, setCategory] = useState<string>(v.categoryKey ?? profile.categoryKey ?? "");
  const [waSame, setWaSame] = useState<boolean>(v.whatsappSame !== undefined ? v.whatsappSame === "on" : !profile.whatsapp || profile.whatsapp === profile.phone);

  return (
    <form action={action} className="space-y-10" noValidate>
      <section className="space-y-6">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-app-muted">{t.shopSection}</h2>

        <Field label={t.name} error={err.name && t.errors.name}>
          <input name="name" data-agent="basics.name" defaultValue={init("name")} placeholder={t.namePlaceholder} autoComplete="organization" className={inputClass(err.name)} />
        </Field>

        <fieldset>
          <legend className="text-base font-medium">{t.category}</legend>
          <div className="mt-3 grid auto-rows-fr grid-cols-2 gap-2.5 sm:grid-cols-3">
            {CATEGORY_KEYS.map((k) => (
              <label key={k} className="flex cursor-pointer">
                <input type="radio" name="categoryKey" value={k} checked={category === k} onChange={() => setCategory(k)} className="peer sr-only" />
                <span
                  data-agent={`basics.category.${k}`}
                  className="flex min-h-16 w-full items-center gap-2.5 rounded-2xl border-2 border-line bg-card px-3.5 py-3 text-base transition peer-checked:border-brand peer-checked:bg-brand/5 peer-focus-visible:border-brand"
                >
                  <span aria-hidden className="text-xl">{CATEGORY_ICON[k]}</span>
                  <span className="leading-snug">{cats[k]}</span>
                </span>
              </label>
            ))}
          </div>
          {category === "other" && (
            <div className="mt-4">
              <Field label={t.categoryOther}>
                <input name="category" defaultValue={init("category")} placeholder={t.categoryOtherPlaceholder} className={inputClass(err.category)} />
              </Field>
            </div>
          )}
          {err.category && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{t.errors.category}</p>}
        </fieldset>

        <div className="space-y-3">
          <Field label={t.ownerName} hint={strings(lang).common.optional}>
            <input name="ownerName" data-agent="basics.ownerName" defaultValue={init("ownerName")} placeholder={t.ownerNamePlaceholder} autoComplete="name" className={inputClass()} />
          </Field>
          <Toggle name="showOwnerName" label={t.showOwnerName} defaultChecked={v.showOwnerName !== undefined ? v.showOwnerName === "on" : profile.showOwnerName !== false} />
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-app-muted">{t.contactSection}</h2>

        <div className="space-y-3">
          <PhoneField name="phone" agent="basics.phone" label={t.phone} lang={lang} defaultValue={init("phone")} serverError={err.phone ? t.errors.phone : undefined} />
          <Toggle name="whatsappSame" label={t.whatsappSame} defaultChecked={waSame} onChange={setWaSame} />
          {!waSame && (
            <PhoneField name="whatsapp" label={t.whatsapp} hint={strings(lang).common.optional} lang={lang} defaultValue={init("whatsapp")} serverError={err.whatsapp ? t.errors.whatsapp : undefined} />
          )}
        </div>

        <Field label={t.address} error={err.address && t.errors.address}>
          <textarea name="address" data-agent="basics.address" rows={2} defaultValue={init("address")} placeholder={t.addressPlaceholder} autoComplete="street-address" className={inputClass(err.address)} />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field label={t.city} error={err.city && t.errors.city}>
            <input name="city" data-agent="basics.city" defaultValue={init("city")} placeholder={t.cityPlaceholder} autoComplete="address-level2" className={inputClass(err.city)} />
          </Field>
          <Field label={t.landmark} hint={strings(lang).common.optional}>
            <input name="landmark" defaultValue={init("landmark")} placeholder={t.landmarkPlaceholder} className={inputClass()} />
          </Field>
        </div>
      </section>

      <div className="sticky bottom-0 -mx-5 border-t border-line bg-app-bg/95 px-5 py-4 backdrop-blur">
        <button
          type="submit"
          disabled={pending}
          data-agent="basics.submit"
          className="w-full rounded-full bg-brand px-8 py-4 text-lg font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        >
          {pending ? strings(lang).common.saving : t.submit}
        </button>
      </div>
    </form>
  );
}

/** Mobile number with +91 shown, checked when the owner leaves the field (not only on submit). */
function PhoneField({ name, agent, label, hint, lang, defaultValue, serverError }: { name: string; agent?: string; label: string; hint?: string; lang: Lang; defaultValue: string; serverError?: string }) {
  const t = strings(lang).basics;
  const [value, setValue] = useState(defaultValue.replace(/^\+91\s?/, ""));
  const [touched, setTouched] = useState(false);
  const problem = value.trim() ? phoneProblem(value) : null;
  const clientMessage = problem ? (problem.kind === "start" ? t.errors.phoneStart : t.errors.phoneDigits(problem.digits)) : undefined;
  // Before they leave the field, only the server's verdict from the last submit; after, our own (plus "required" if empty).
  const message = touched ? (clientMessage ?? (value.trim() ? undefined : serverError)) : serverError;
  const ok = touched && value.trim() && !problem ? normaliseIndianMobile(value) : null;
  return (
    <Field label={label} hint={hint} error={message}>
      <span className="flex">
        <span className="grid place-items-center rounded-l-2xl border-2 border-r-0 border-line bg-app-bg px-4 text-lg text-app-muted">+91</span>
        <input
          name={name}
          data-agent={agent}
          inputMode="tel"
          autoComplete="tel-national"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={!!message}
          placeholder={t.phonePlaceholder}
          className={`${inputClass(!!message)} rounded-l-none`}
        />
      </span>
      {ok && <span className="mt-2 block text-sm font-medium text-green-700">✓ {ok}</span>}
    </Field>
  );
}
