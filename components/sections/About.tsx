import type { SectionOf } from "@/lib/site/schema";
import { Icon, PhotoSlot, SectionShell, shopPhoto, type SectionProps } from "./shared";

type P = SectionProps<SectionOf<"about">>;

/** A: photo + story + checklist. */
function AboutA({ section, profile }: P) {
  const c = section.content;
  return (
    <SectionShell id="about" tone="surface">
      <div className="grid items-center gap-10 @2xl:grid-cols-2">
        <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius)]">
          <PhotoSlot src={shopPhoto(profile, 1)} label={profile.name} tone="accent" target={{ shop: 1 }} />
        </div>
        <div>
          <h2 className="site-h2">{c.heading}</h2>
          <p className="mt-5 text-lg leading-relaxed">{c.body}</p>
          <ul className="mt-6 space-y-3">
            {c.highlights.map((h) => (
              <li key={h} className="flex items-center gap-3">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-text)]">
                  <Icon name="check" className="h-4 w-4" />
                </span>
                <span className="font-medium">{h}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </SectionShell>
  );
}

/** B: centred, narrow text with a stat strip. */
function AboutB({ section }: P) {
  const c = section.content;
  return (
    <SectionShell id="about">
      <div className="mx-auto max-w-3xl text-center">
        <h2 className="site-h2">{c.heading}</h2>
        <p className="mt-5 text-lg leading-relaxed text-[var(--muted)]">{c.body}</p>
      </div>
      {c.highlights.length > 0 && (
        <div className="mx-auto mt-12 grid max-w-4xl gap-4 @2xl:grid-cols-3">
          {c.highlights.map((h) => (
            <div key={h} className="rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center">
              <p className="site-h3 text-[var(--primary)]">{h}</p>
            </div>
          ))}
        </div>
      )}
    </SectionShell>
  );
}

/** C: bold colour band, heading as a statement, numbered highlights. */
function AboutC({ section }: P) {
  const c = section.content;
  return (
    <SectionShell id="about" tone="primary">
      <div className="grid gap-10 @3xl:grid-cols-[1fr_1.2fr]">
        <h2 className="site-h2 text-[clamp(2.25rem,5cqi,3.75rem)]">{c.heading}</h2>
        <div>
          <p className="text-lg leading-relaxed opacity-90">{c.body}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {c.highlights.map((h, i) => (
              <span key={h} className="inline-flex items-center gap-2 rounded-full border border-current/30 px-4 py-2 text-sm font-semibold">
                <span className="text-[var(--accent)]">0{i + 1}</span> {h}
              </span>
            ))}
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

export const About = { A: AboutA, B: AboutB, C: AboutC };
