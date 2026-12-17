import type { SectionOf } from "@/lib/site/schema";
import { initials } from "@/lib/site/helpers";
import { SectionShell, type SectionProps } from "./shared";

type P = SectionProps<SectionOf<"testimonials">>;

/** Quotes come only from the owner's profile. The AI never writes reviews. */

function TestimonialsA({ section, profile }: P) {
  if (!profile.testimonials.length) return null;
  return (
    <SectionShell id="testimonials">
      <h2 className="site-h2 text-center">{section.content.heading}</h2>
      <div className="mt-10 grid gap-5 @3xl:grid-cols-2">
        {profile.testimonials.map((t) => (
          <figure key={t.quote} className="rounded-[var(--radius)] border border-[var(--accent)]/50 bg-[var(--surface)] p-7">
            <span className="text-5xl leading-none text-[var(--accent)]" style={{ fontFamily: "var(--font-heading)" }}>“</span>
            <blockquote className="-mt-3 text-lg leading-relaxed">{t.quote}</blockquote>
            {t.author && <figcaption className="mt-4 font-semibold text-[var(--primary)]">{t.author}</figcaption>}
          </figure>
        ))}
      </div>
    </SectionShell>
  );
}

function TestimonialsB({ section, profile }: P) {
  const [first, ...rest] = profile.testimonials;
  if (!first) return null;
  return (
    <SectionShell id="testimonials" tone="surface">
      <p className="text-sm font-medium uppercase tracking-widest text-[var(--primary)]">{section.content.heading}</p>
      <blockquote className="site-h2 mt-6 max-w-4xl font-normal leading-snug">“{first.quote}”</blockquote>
      {first.author && <p className="mt-5 text-[var(--muted)]">{first.author}</p>}
      {rest.length > 0 && (
        <div className="mt-10 grid gap-5 border-t border-[var(--muted)]/20 pt-8 @3xl:grid-cols-2">
          {rest.map((t) => (
            <figure key={t.quote}>
              <blockquote className="text-[var(--muted)]">“{t.quote}”</blockquote>
              {t.author && <figcaption className="mt-2 text-sm font-semibold">{t.author}</figcaption>}
            </figure>
          ))}
        </div>
      )}
    </SectionShell>
  );
}

function TestimonialsC({ section, profile }: P) {
  if (!profile.testimonials.length) return null;
  return (
    <SectionShell id="testimonials">
      <h2 className="site-h2 text-center">{section.content.heading}</h2>
      <div className="mx-auto mt-10 max-w-3xl space-y-6">
        {profile.testimonials.map((t, i) => (
          <figure key={t.quote} className={`flex max-w-xl items-start gap-4 ${i % 2 ? "ml-auto flex-row-reverse text-right" : ""}`}>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--accent)] font-bold text-[var(--bg)]">{initials(t.author)}</span>
            <div className="rounded-[var(--radius)] bg-[var(--surface)] p-5">
              <blockquote className="leading-relaxed">{t.quote}</blockquote>
              {t.author && <figcaption className="mt-2 text-sm font-semibold text-[var(--primary)]">{t.author}</figcaption>}
            </div>
          </figure>
        ))}
      </div>
    </SectionShell>
  );
}

export const Testimonials = { A: TestimonialsA, B: TestimonialsB, C: TestimonialsC };
