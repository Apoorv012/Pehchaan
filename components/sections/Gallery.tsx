import type { SectionOf } from "@/lib/site/schema";
import { PhotoSlot, SectionShell, shopPhoto, type SectionProps } from "./shared";

type P = SectionProps<SectionOf<"gallery">>;

/** Gallery photos are shop photos 2, 3, …; empty ones show item photos, then labelled placeholders. */
function slots(p: P["profile"], n: number) {
  return Array.from({ length: n }, (_, i) => ({ src: shopPhoto(p, 2 + i), label: p.offerings[i % Math.max(1, p.offerings.length)]?.name, target: { shop: 2 + i } }));
}

function GalleryA({ section, profile }: P) {
  return (
    <SectionShell id="gallery">
      <h2 className="site-h2 text-center">{section.content.heading}</h2>
      <div className="mt-10 grid grid-cols-2 gap-3 @3xl:grid-cols-3">
        {slots(profile, 6).map((s, i) => (
          <div key={i} className="aspect-square overflow-hidden rounded-[var(--radius)]">
            <PhotoSlot {...s} tone={i % 2 ? "accent" : "primary"} />
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

function GalleryB({ section, profile }: P) {
  const s = slots(profile, 5);
  return (
    <SectionShell id="gallery" tone="surface">
      <h2 className="site-h2">{section.content.heading}</h2>
      <div className="mt-10 grid h-[28rem] grid-cols-4 grid-rows-2 gap-3">
        <div className="col-span-2 row-span-2 overflow-hidden rounded-[var(--radius)]"><PhotoSlot {...s[0]} /></div>
        {s.slice(1).map((x, i) => (
          <div key={i} className="overflow-hidden rounded-[var(--radius)]"><PhotoSlot {...x} tone={i % 2 ? "primary" : "accent"} /></div>
        ))}
      </div>
    </SectionShell>
  );
}

function GalleryC({ section, profile }: P) {
  return (
    <section id="gallery" className="site-section bg-[var(--bg)]">
      <div className="mx-auto max-w-6xl px-5 @2xl:px-8">
        <h2 className="site-h2">{section.content.heading}</h2>
      </div>
      <div className="mt-10 flex snap-x gap-4 overflow-x-auto px-5 pb-4 @2xl:px-8">
        {slots(profile, 6).map((s, i) => (
          <div key={i} className="h-72 w-60 shrink-0 snap-start overflow-hidden rounded-[var(--radius)]">
            <PhotoSlot {...s} tone={i % 2 ? "accent" : "primary"} />
          </div>
        ))}
      </div>
    </section>
  );
}

export const Gallery = { A: GalleryA, B: GalleryB, C: GalleryC };
