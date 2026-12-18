import { z } from "zod";

/**
 * SiteDoc: the only thing the AI produces for a website. It is JSON, never HTML.
 * Fixed, hand-built components render it.
 *
 * Hard facts (prices, hours, phone, address) are NOT copied into the SiteDoc.
 * Sections read them from the BusinessProfile at render time, so a co-pilot edit
 * to the profile shows up on the live site immediately and the AI can't invent them.
 * The AI only writes copy (headlines, descriptions) and picks layouts + theme.
 *
 * Copy must mention facts only through placeholders, filled at render time by lib/site/tokens.ts:
 *   {{name}} {{ownerName}} {{city}} {{phone}} {{since}} {{yearsRunning}} {{offering:<id>}} {{price:<id>}}
 * e.g. "Pure desi ghee mithai since {{since}}". tokeniseDoc() converts literal facts and flags the rest.
 */

export const FONT_KEYS = [
  "playfair", // Playfair Display: classic serif
  "dmserif", // DM Serif Display: elegant display serif
  "rozha", // Rozha One: bold Devanagari + Latin display
  "yatra", // Yatra One: festive Devanagari + Latin
  "poppins", // Poppins: geometric sans, has Devanagari
  "inter", // Inter: neutral sans
  "nunito", // Nunito: rounded friendly sans
  "mukta", // Mukta: Devanagari-first sans
  "lora", // Lora: readable serif body
] as const;
export type FontKey = (typeof FONT_KEYS)[number];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const ThemeSchema = z.object({
  name: z.string(), // "Marigold", "Clean slate"
  palette: z.object({
    bg: hex,
    surface: hex,
    text: hex,
    muted: hex,
    primary: hex,
    primaryText: hex,
    accent: hex,
  }),
  fonts: z.object({
    heading: z.enum(FONT_KEYS),
    body: z.enum(FONT_KEYS),
    accent: z.enum(FONT_KEYS).optional(), // only used by the hero, if at all
  }),
  radius: z.enum(["none", "soft", "round"]),
  buttonStyle: z.enum(["solid", "outline", "pill"]),
  spacing: z.enum(["compact", "comfortable", "airy"]),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const CTA_ACTIONS = ["whatsapp", "call", "directions", "offerings"] as const;
export const CtaSchema = z.object({ label: z.string(), action: z.enum(CTA_ACTIONS) });
export type Cta = z.infer<typeof CtaSchema>;

export const LAYOUTS = ["A", "B", "C"] as const;
export type Layout = (typeof LAYOUTS)[number];

const base = { id: z.string(), layout: z.enum(LAYOUTS), hidden: z.boolean().optional() }; // hidden: switched off from the dashboard, kept for later

export const HeroSchema = z.object({
  ...base,
  type: z.literal("hero"),
  content: z.object({
    eyebrow: z.string().optional(),
    headline: z.string(),
    subheadline: z.string(),
    primaryCta: CtaSchema,
    secondaryCta: CtaSchema.optional(),
  }),
});

export const AboutSchema = z.object({
  ...base,
  type: z.literal("about"),
  content: z.object({
    heading: z.string(),
    body: z.string(),
    highlights: z.array(z.string()).max(4).default([]),
  }),
});

export const OfferingsSchema = z.object({
  ...base,
  type: z.literal("offerings"),
  content: z.object({
    heading: z.string(),
    intro: z.string().optional(),
    // Descriptions keyed by profile offering id. Name and price always come from the profile.
    descriptions: z.record(z.string(), z.string()).default({}),
  }),
});

export const FeaturesSchema = z.object({
  ...base,
  type: z.literal("features"),
  content: z.object({
    heading: z.string(),
    items: z
      .array(z.object({ title: z.string(), text: z.string(), icon: z.string().optional() }))
      .max(6),
  }),
});

export const GallerySchema = z.object({
  ...base,
  type: z.literal("gallery"),
  content: z.object({ heading: z.string(), caption: z.string().optional() }),
});

export const TestimonialsSchema = z.object({
  ...base,
  type: z.literal("testimonials"),
  content: z.object({ heading: z.string() }), // quotes come from the profile
});

export const VisitSchema = z.object({
  ...base,
  type: z.literal("visit"),
  content: z.object({ heading: z.string(), note: z.string().optional() }), // hours/address/phone from profile
});

export const FooterSchema = z.object({
  ...base,
  type: z.literal("footer"),
  content: z.object({ tagline: z.string() }),
});

export const SectionSchema = z.discriminatedUnion("type", [
  HeroSchema,
  AboutSchema,
  OfferingsSchema,
  FeaturesSchema,
  GallerySchema,
  TestimonialsSchema,
  VisitSchema,
  FooterSchema,
]);
export type Section = z.infer<typeof SectionSchema>;
export type SectionType = Section["type"];
export type SectionOf<T extends SectionType> = Extract<Section, { type: T }>;

export const SECTION_ORDER: SectionType[] = [
  "hero",
  "about",
  "offerings",
  "features",
  "gallery",
  "testimonials",
  "visit",
  "footer",
];

export const SiteDocSchema = z.object({
  direction: z.string(), // "Traditional & warm"
  theme: ThemeSchema,
  sections: z.array(SectionSchema),
});
export type SiteDoc = z.infer<typeof SiteDocSchema>;
