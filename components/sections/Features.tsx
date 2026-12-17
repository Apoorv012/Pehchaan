import type { SectionOf } from "@/lib/site/schema";
import { Icon, SectionShell, type SectionProps } from "./shared";

type P = SectionProps<SectionOf<"features">>;

/** A: icon cards in a row. */
function FeaturesA({ section }: P) {
  const c = section.content;
  return (
    <SectionShell id="features" tone="surface">
      <h2 className="site-h2 text-center">{c.heading}</h2>
      <div className="mt-10 grid gap-5 @2xl:grid-cols-3">
        {c.items.map((it) => (
          <div key={it.title} className="rounded-[var(--radius)] bg-[var(--bg)] p-7 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[var(--accent)]/20 text-[var(--primary)]">
              <Icon name={it.icon} className="h-7 w-7" />
            </span>
            <h3 className="site-h3 mt-4">{it.title}</h3>
            <p className="mt-2 text-[var(--muted)]">{it.text}</p>
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

/** B: heading on the left, a tidy list on the right. */
function FeaturesB({ section }: P) {
  const c = section.content;
  return (
    <SectionShell id="features">
      <div className="grid gap-10 @3xl:grid-cols-[0.8fr_1.2fr]">
        <h2 className="site-h2">{c.heading}</h2>
        <ul className="divide-y divide-[var(--muted)]/20">
          {c.items.map((it) => (
            <li key={it.title} className="flex gap-5 py-5 first:pt-0">
              <Icon name={it.icon} className="mt-1 h-6 w-6 shrink-0 text-[var(--primary)]" />
              <div>
                <h3 className="site-h3">{it.title}</h3>
                <p className="mt-1 text-[var(--muted)]">{it.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SectionShell>
  );
}

/** C: big numbered tiles. */
function FeaturesC({ section }: P) {
  const c = section.content;
  return (
    <SectionShell id="features" tone="surface">
      <h2 className="site-h2 max-w-3xl">{c.heading}</h2>
      <div className="mt-10 grid gap-5 @3xl:grid-cols-3">
        {c.items.map((it, i) => (
          <div key={it.title} className="relative overflow-hidden rounded-[var(--radius)] border-2 border-[var(--accent)] p-7">
            <span className="absolute -right-2 -top-6 text-8xl font-bold text-[var(--accent)] opacity-20" style={{ fontFamily: "var(--font-heading)" }}>
              {i + 1}
            </span>
            <Icon name={it.icon} className="h-8 w-8 text-[var(--primary)]" />
            <h3 className="site-h3 mt-4">{it.title}</h3>
            <p className="mt-2 text-[var(--muted)]">{it.text}</p>
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

export const Features = { A: FeaturesA, B: FeaturesB, C: FeaturesC };
