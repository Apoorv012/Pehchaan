import type { SectionOf } from "@/lib/site/schema";
import type { SectionProps } from "./shared";

type P = SectionProps<SectionOf<"footer">>;

function FooterA({ section, profile }: P) {
  return (
    <footer className="bg-[var(--text)] px-5 py-12 text-center text-[var(--bg)]">
      <p className="site-h3">{profile.name}</p>
      <p className="mt-2 opacity-70">{section.content.tagline}</p>
      <p className="mt-6 text-sm opacity-60">{[profile.address, profile.phone].filter(Boolean).join(" · ")}</p>
      <p className="mt-6 text-xs opacity-40">Made with Pehchaan</p>
    </footer>
  );
}

function FooterB({ section, profile }: P) {
  return (
    <footer className="border-t border-[var(--muted)]/20 bg-[var(--bg)] px-5 py-8 @2xl:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 text-sm text-[var(--muted)] @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <p><span className="font-semibold text-[var(--text)]">{profile.name}</span> · {section.content.tagline}</p>
        <p>{profile.phone} · Made with Pehchaan</p>
      </div>
    </footer>
  );
}

export const Footer = { A: FooterA, B: FooterB, C: FooterA };
