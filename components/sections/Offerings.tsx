import { orderedOfferings, spotlight } from "@/lib/site/helpers";
import type { SectionOf } from "@/lib/site/schema";
import { PhotoSlot, SectionShell, type SectionProps } from "./shared";

type P = SectionProps<SectionOf<"offerings">>;

/** Names, prices and notes always come from the profile. A version's own descriptions only fill in, while choosing, for items with no note. */

/** A: printed menu card with dotted leaders. */
function OfferingsA({ section, profile }: P) {
  const c = section.content;
  return (
    <SectionShell id="offerings">
      <div className="mx-auto max-w-3xl rounded-[var(--radius)] border-2 border-[var(--accent)] bg-[var(--bg)] p-6 @2xl:p-12">
        <h2 className="site-h2 text-center">{c.heading}</h2>
        {c.intro && <p className="mt-3 text-center text-[var(--muted)]">{c.intro}</p>}
        <ul className="mt-10 space-y-7">
          {orderedOfferings(profile).map((o) => (
            <li key={o.id} className="flex items-start gap-4">
              {o.photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={o.photo} alt={o.name} className="h-16 w-16 shrink-0 rounded-full object-cover" />
              )}
              <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-3">
                <span className="site-h3">{o.name}</span>
                {o.featured && <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-[var(--text)]">Bestseller</span>}
                <span className="flex-1 border-b-2 border-dotted border-[var(--muted)]/40" />
                {o.price && <span className="whitespace-nowrap font-semibold text-[var(--primary)]">{o.price}</span>}
              </div>
              {(o.note || c.descriptions[o.id]) && <p className="mt-1 text-[var(--muted)]">{o.note || c.descriptions[o.id]}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SectionShell>
  );
}

/** B: photo cards in a grid with a price pill. */
function OfferingsB({ section, profile }: P) {
  const c = section.content;
  return (
    <SectionShell id="offerings" tone="surface">
      <div className="flex items-end justify-between gap-6">
        <div>
          <h2 className="site-h2">{c.heading}</h2>
          {c.intro && <p className="mt-3 text-[var(--muted)]">{c.intro}</p>}
        </div>
      </div>
      <div className="mt-10 grid gap-5 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {orderedOfferings(profile).map((o, i) => (
          <article key={o.id} className="overflow-hidden rounded-[var(--radius)] bg-[var(--bg)] shadow-sm">
            <div className="h-44">
              <PhotoSlot src={o.photo} label={o.name} tone={i % 2 ? "accent" : "primary"} target={{ item: o.id }} />
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="site-h3">{o.name}</h3>
                {o.price && (
                  <span className="whitespace-nowrap rounded-full bg-[var(--primary)] px-3 py-1 text-sm font-semibold text-[var(--primary-text)]">{o.price}</span>
                )}
              </div>
              {(o.note || c.descriptions[o.id]) && <p className="mt-2 text-sm text-[var(--muted)]">{o.note || c.descriptions[o.id]}</p>}
            </div>
          </article>
        ))}
      </div>
    </SectionShell>
  );
}

/** C: one big featured item, the rest as compact tiles. */
function OfferingsC({ section, profile }: P) {
  const c = section.content;
  const { first, rest } = spotlight(profile);
  if (!first) return null;
  return (
    <SectionShell id="offerings">
      <h2 className="site-h2 text-center">{c.heading}</h2>
      {c.intro && <p className="mt-3 text-center text-[var(--muted)]">{c.intro}</p>}
      <div className="mt-10 grid gap-5 @5xl:grid-cols-2">
        <article className="relative min-h-80 overflow-hidden rounded-[var(--radius)]">
          <PhotoSlot src={first.photo} label={first.name} target={{ item: first.id }} />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-6 text-white">
            <p className="text-sm uppercase tracking-widest text-[var(--accent)]">Most loved</p>
            <h3 className="site-h2 mt-1 text-white">{first.name}</h3>
            <p className="mt-1 opacity-90">{first.note || c.descriptions[first.id]}</p>
            {first.price && <p className="mt-3 text-xl font-bold">{first.price}</p>}
          </div>
        </article>
        <div className="grid gap-4 @2xl:grid-cols-2">
          {rest.map((o) => (
            <article key={o.id} className="rounded-[var(--radius)] border border-[var(--muted)]/25 bg-[var(--surface)] p-5">
              <h3 className="site-h3">{o.name}</h3>
              {(o.note || c.descriptions[o.id]) && <p className="mt-1 text-sm text-[var(--muted)]">{o.note || c.descriptions[o.id]}</p>}
              {o.price && <p className="mt-3 font-bold text-[var(--primary)]">{o.price}</p>}
            </article>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}

export const Offerings = { A: OfferingsA, B: OfferingsB, C: OfferingsC };
