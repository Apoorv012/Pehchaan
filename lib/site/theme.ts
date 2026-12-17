import type { CSSProperties } from "react";
import { fontVar } from "./fonts";
import type { Theme } from "./schema";

/** Turn theme tokens into CSS variables consumed by the section components (see app/globals.css `.site`). */
export function themeStyle(t: Theme): CSSProperties {
  const radius = { none: "0px", soft: "10px", round: "22px" }[t.radius];
  const btnRadius = t.buttonStyle === "pill" ? "999px" : radius;
  const space = { compact: "3.5rem", comfortable: "5rem", airy: "7rem" }[t.spacing];
  return {
    "--bg": t.palette.bg,
    "--surface": t.palette.surface,
    "--text": t.palette.text,
    "--muted": t.palette.muted,
    "--primary": t.palette.primary,
    "--primary-text": t.palette.primaryText,
    "--accent": t.palette.accent,
    "--radius": radius,
    "--btn-radius": btnRadius,
    "--section-y": space,
    "--font-heading": fontVar(t.fonts.heading),
    "--font-body": fontVar(t.fonts.body),
    "--font-accent": fontVar(t.fonts.accent ?? t.fonts.heading),
  } as CSSProperties;
}

export function buttonClass(t: Theme, variant: "primary" | "secondary" = "primary"): string {
  if (variant === "secondary") return "site-btn site-btn-secondary";
  return t.buttonStyle === "outline" ? "site-btn site-btn-outline" : "site-btn site-btn-primary";
}
