import type { BusinessProfile } from "@/lib/profile/schema";
import { ctaHref } from "@/lib/site/helpers";
import type { Cta, Section, Theme } from "@/lib/site/schema";

export type SectionProps<S extends Section = Section> = {
  section: S;
  profile: BusinessProfile;
  theme: Theme;
};

export function CtaButton({ cta, profile, theme, variant = "primary" }: { cta: Cta; profile: BusinessProfile; theme: Theme; variant?: "primary" | "secondary" }) {
  const href = ctaHref(cta, profile);
  const external = href.startsWith("http");
  const cls =
    variant === "secondary"
      ? "site-btn site-btn-secondary"
      : theme.buttonStyle === "outline"
        ? "site-btn site-btn-outline"
        : "site-btn site-btn-primary";
  return (
    <a href={href} className={cls} data-cta={cta.action} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
      {cta.action === "whatsapp" && <Icon name="whatsapp" className="h-5 w-5" />}
      {cta.action === "call" && <Icon name="phone" className="h-5 w-5" />}
      {cta.action === "directions" && <Icon name="pin" className="h-5 w-5" />}
      {cta.label}
    </a>
  );
}

/**
 * Stand-in for a real photo. Real photos come from the owner (upload / Google Maps import, a next step).
 * Patterned so it reads as intentional, not broken.
 */
export function PhotoSlot({ label, src, className = "", tone = "primary" }: { label?: string; src?: string; className?: string; tone?: "primary" | "accent" }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={label ?? ""} className={`h-full w-full object-cover ${className}`} />;
  }
  const c = tone === "primary" ? "var(--primary)" : "var(--accent)";
  return (
    <div
      className={`relative flex h-full w-full items-end overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(circle at 20% 20%, color-mix(in srgb, ${c} 35%, transparent) 0 18%, transparent 19%),
          radial-gradient(circle at 80% 70%, color-mix(in srgb, var(--accent) 30%, transparent) 0 22%, transparent 23%),
          repeating-linear-gradient(45deg, color-mix(in srgb, ${c} 10%, var(--surface)) 0 12px, var(--surface) 12px 24px)`,
      }}
      aria-label={label ? `Photo placeholder: ${label}` : "Photo placeholder"}
      role="img"
    >
      {label && (
        <span className="m-3 rounded-full bg-[var(--bg)]/80 px-3 py-1 text-xs font-medium text-[var(--muted)] backdrop-blur">
          {label}
        </span>
      )}
    </div>
  );
}

const PATHS: Record<string, string> = {
  gift: "M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z",
  truck: "M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  box: "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.3 7 12 12l8.7-5M12 22V12",
  star: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z",
  heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z",
  leaf: "M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10zM2 21c0-3 1.9-5.4 5.1-6",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  pin: "M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z",
  whatsapp: "M3 21l1.7-5.1A9 9 0 1 1 8 19.6L3 21zM9 8.5c0 3.6 2.9 6.5 6.5 6.5l1-1.5-2-1-1 1c-1.2-.5-2.5-1.8-3-3l1-1-1-2L9 8.5z",
  check: "M20 6 9 17l-5-5",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z",
};

export function Icon({ name, className = "h-6 w-6" }: { name?: string; className?: string }) {
  const d = PATHS[name ?? "sparkle"] ?? PATHS.sparkle;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function SectionShell({ id, children, tone = "bg", className = "" }: { id: string; children: React.ReactNode; tone?: "bg" | "surface" | "primary"; className?: string }) {
  const bg = { bg: "bg-[var(--bg)]", surface: "bg-[var(--surface)]", primary: "bg-[var(--primary)] text-[var(--primary-text)]" }[tone];
  return (
    <section id={id} className={`site-section ${bg} ${className}`}>
      <div className="mx-auto w-full max-w-6xl px-5 @2xl:px-8">{children}</div>
    </section>
  );
}
