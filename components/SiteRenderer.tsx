import type { BusinessProfile } from "@/lib/profile/schema";
import { themeStyle } from "@/lib/site/theme";
import { resolveSection } from "@/lib/site/tokens";
import type { Section, SiteDoc, Theme } from "@/lib/site/schema";
import { About } from "./sections/About";
import { Features } from "./sections/Features";
import { Footer } from "./sections/Footer";
import { Gallery } from "./sections/Gallery";
import { Hero } from "./sections/Hero";
import { Offerings } from "./sections/Offerings";
import { Testimonials } from "./sections/Testimonials";
import { Visit } from "./sections/Visit";
import type { SectionProps } from "./sections/shared";

// Each section type maps to its A/B/C layouts. Adding a layout = one component + one entry here.
const REGISTRY = {
  hero: Hero,
  about: About,
  offerings: Offerings,
  features: Features,
  gallery: Gallery,
  testimonials: Testimonials,
  visit: Visit,
  footer: Footer,
} as const;

export function SectionView({ section, profile, theme }: { section: Section; profile: BusinessProfile; theme: Theme }) {
  const C = REGISTRY[section.type][section.layout] as (p: SectionProps) => React.ReactNode;
  // Placeholders like {{name}} or {{price:o1}} are filled from the profile here, at render time.
  const resolved = resolveSection(section, profile);
  return (
    <div data-section={section.type} data-layout={section.layout}>
      <C section={resolved} profile={profile} theme={theme} />
    </div>
  );
}

/** Theme wrapper. Use alone to render a single section (pick screen) with a given theme. */
export function SiteTheme({ theme, children, className = "" }: { theme: Theme; children: React.ReactNode; className?: string }) {
  return (
    <div className={`site ${className}`} style={themeStyle(theme)}>
      {children}
    </div>
  );
}

export function SiteRenderer({ doc, profile }: { doc: SiteDoc; profile: BusinessProfile }) {
  return (
    <SiteTheme theme={doc.theme}>
      {doc.sections
        .filter((s) => !s.hidden)
        .map((s) => (
          <SectionView key={s.id} section={s} profile={profile} theme={doc.theme} />
        ))}
    </SiteTheme>
  );
}
