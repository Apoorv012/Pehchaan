import type { SectionOf } from "@/lib/site/schema";
import { CtaButton, PhotoSlot, shopPhoto, type SectionProps } from "./shared";

/** Hero B shows three photos: the main one, then the first two gallery photos (1 is the story photo). */
const HERO_B_SLOTS = [0, 2, 3];

type P = SectionProps<SectionOf<"hero">>;

/** A, "Jharokha": text beside an arched photo frame. Traditional. */
function HeroA({ section, profile, theme }: P) {
  const c = section.content;
  const hero = profile.offerings.find((o) => o.featured) ?? profile.offerings[0];
  return (
    <section id="top" className="site-section bg-[var(--bg)]">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 @2xl:px-8 @3xl:grid-cols-[1.1fr_0.9fr]">
        <div>
          {c.eyebrow && <p className="site-eyebrow">{c.eyebrow}</p>}
          <h1 className="site-h1 mt-3">{c.headline}</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--muted)]">{c.subheadline}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <CtaButton cta={c.primaryCta} profile={profile} theme={theme} />
            {c.secondaryCta && <CtaButton cta={c.secondaryCta} profile={profile} theme={theme} variant="secondary" />}
          </div>
        </div>
        <div className="relative mx-auto aspect-[4/5] w-full max-w-sm">
          <div className="absolute -inset-3 rounded-t-full border-2 border-[var(--accent)]" />
          <div className="relative h-full overflow-hidden rounded-t-full">
            <PhotoSlot src={shopPhoto(profile, 0)} label={hero?.name} target={{ shop: 0 }} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** B, "Clean": big left-aligned headline, wide photo band underneath. Modern. */
function HeroB({ section, profile, theme }: P) {
  const c = section.content;
  return (
    <section id="top" className="site-section bg-[var(--bg)]">
      <div className="mx-auto max-w-6xl px-5 @2xl:px-8">
        {c.eyebrow && <p className="text-sm font-medium tracking-wide text-[var(--primary)]">{c.eyebrow}</p>}
        <h1 className="site-h1 mt-4 max-w-4xl">{c.headline}</h1>
        <div className="mt-6 flex flex-col gap-6 @3xl:flex-row @3xl:items-end @3xl:justify-between">
          <p className="max-w-xl text-lg leading-relaxed text-[var(--muted)]">{c.subheadline}</p>
          <div className="flex flex-wrap gap-3">
            <CtaButton cta={c.primaryCta} profile={profile} theme={theme} />
            {c.secondaryCta && <CtaButton cta={c.secondaryCta} profile={profile} theme={theme} variant="secondary" />}
          </div>
        </div>
        <div className="mt-12 grid h-64 grid-cols-3 gap-3 @2xl:h-80">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`overflow-hidden rounded-[var(--radius)] ${i === 1 ? "translate-y-6" : ""}`}>
              <PhotoSlot src={shopPhoto(profile, HERO_B_SLOTS[i])} label={profile.offerings[i]?.name} tone={i === 1 ? "accent" : "primary"} target={{ shop: HERO_B_SLOTS[i] }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** C, "Poster": full-bleed colour block, huge centred headline, festive dots. Bold. */
function HeroC({ section, profile, theme }: P) {
  const c = section.content;
  return (
    <section id="top" className="relative overflow-hidden bg-[var(--surface)] py-24 @2xl:py-32">
      <div aria-hidden className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[var(--accent)] opacity-30 blur-2xl" />
      <div aria-hidden className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-[var(--primary)] opacity-25 blur-2xl" />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.12]"
        style={{ backgroundImage: "radial-gradient(var(--primary) 1.5px, transparent 1.5px)", backgroundSize: "22px 22px" }}
      />
      <div className="relative mx-auto max-w-4xl px-5 text-center @2xl:px-8">
        {c.eyebrow && (
          <p className="inline-block rounded-full border border-[var(--accent)] px-4 py-1 text-sm text-[var(--muted)]">{c.eyebrow}</p>
        )}
        <h1 className="site-h1 mt-6 text-[clamp(2.75rem,7cqi,5.5rem)]" style={{ fontFamily: "var(--font-accent)" }}>
          {c.headline}
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-[var(--muted)]">{c.subheadline}</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <CtaButton cta={c.primaryCta} profile={profile} theme={theme} />
          {c.secondaryCta && <CtaButton cta={c.secondaryCta} profile={profile} theme={theme} variant="secondary" />}
        </div>
      </div>
    </section>
  );
}

export const Hero = { A: HeroA, B: HeroB, C: HeroC };
