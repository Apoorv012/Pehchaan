import type { Lang } from "@/lib/i18n";
import type { BusinessProfile, CategoryKey } from "@/lib/profile/schema";
import type { VersionPlan } from "./directions";
import type { Section, SectionType, SiteDoc } from "./schema";
import { tokeniseDoc } from "./tokens";

/**
 * A complete SiteDoc without any AI: used when Gemini is off or fails, and as the per-field
 * fallback when the AI's copy fails the fact check. Copy only states what the owner told us,
 * and every fact goes through a placeholder.
 */

type Copy = { headlines: string[]; about: string; offerings: string; features: string; testimonials: string; visit: string; whatsapp: string; see: string; directions: string; gallery: string };

const HEADLINES: Record<Lang, Record<CategoryKey, string[]>> = {
  en: {
    sweets_bakery: ["Fresh mithai, made the way it should be", "Sweets for every celebration", "Made fresh every morning"],
    restaurant: ["Food that brings you back", "Fresh, hot and full of flavour", "Your table is ready"],
    salon: ["Look good, feel better", "Care you can see", "Your style, done right"],
    clothing: ["Clothes that fit you perfectly", "Made for your big days", "Style, stitched with care"],
    kirana: ["Everything for your home, close by", "Daily needs at honest prices", "Your neighbourhood store"],
    clinic: ["Care you can trust", "Your health, in good hands", "Gentle care for the whole family"],
    services: ["Fixed right, the first time", "Quick, honest service", "We come when you call"],
    coaching: ["Learn with confidence", "Where students grow", "Clear teaching, real results"],
    other: ["Welcome to {{name}}", "Good work, done honestly", "Here to help you"],
  },
  hi: {
    sweets_bakery: ["ताज़ी मिठाई, असली स्वाद", "हर ख़ुशी के लिए मिठाई", "हर सुबह ताज़ा बनती है"],
    restaurant: ["ऐसा खाना कि आप बार-बार आएँ", "ताज़ा, गरम और स्वाद से भरा", "आपकी टेबल तैयार है"],
    salon: ["अच्छे दिखिए, अच्छा महसूस कीजिए", "देखभाल जो दिखती है", "आपका स्टाइल, सही तरीके से"],
    clothing: ["कपड़े जो बिल्कुल फ़िट आएँ", "आपके ख़ास दिनों के लिए", "प्यार से सिला हुआ स्टाइल"],
    kirana: ["घर का सारा सामान, पास में", "रोज़ की ज़रूरतें, सही दाम", "आपकी मोहल्ले की दुकान"],
    clinic: ["भरोसे वाला इलाज", "आपकी सेहत, अच्छे हाथों में", "पूरे परिवार की देखभाल"],
    services: ["पहली बार में सही काम", "जल्दी और ईमानदार सर्विस", "बुलाइए, हम आते हैं"],
    coaching: ["भरोसे के साथ सीखिए", "जहाँ छात्र आगे बढ़ते हैं", "साफ़ पढ़ाई, सच्चे नतीजे"],
    other: ["{{name}} में आपका स्वागत है", "ईमानदारी से किया गया काम", "आपकी मदद के लिए"],
  },
};

const COPY: Record<Lang, Copy> = {
  en: {
    headlines: [],
    about: "Our story",
    offerings: "What we offer",
    features: "Why people choose us",
    testimonials: "What our customers say",
    visit: "Visit us",
    whatsapp: "Message us on WhatsApp",
    see: "See what we offer",
    directions: "Get directions",
    gallery: "A look inside",
  },
  hi: {
    headlines: [],
    about: "हमारी कहानी",
    offerings: "हमारी चीज़ें",
    features: "लोग हमें क्यों चुनते हैं",
    testimonials: "ग्राहक क्या कहते हैं",
    visit: "हमसे मिलिए",
    whatsapp: "WhatsApp पर मैसेज करें",
    see: "हमारी चीज़ें देखें",
    directions: "रास्ता देखें",
    gallery: "दुकान की झलक",
  },
};

const ICON_WORDS: [RegExp, string][] = [
  [/deliver|delivery|डिलीवरी|home/i, "truck"],
  [/wedding|shaadi|शादी|gift|festival|bulk|order|त्योहार/i, "gift"],
  [/pack|box|डिब्बा/i, "box"],
  [/fresh|ताज़|natural|pure|शुद्ध|ghee|घी/i, "leaf"],
  [/time|fast|quick|jaldi|जल्दी|24|open/i, "clock"],
  [/love|care|family|परिवार|प्यार/i, "heart"],
  [/call|phone|फ़ोन/i, "phone"],
  [/quality|best|perfect|trust|भरोसा|अच्छ/i, "star"],
];
export const iconFor = (text: string) => ICON_WORDS.find(([re]) => re.test(text))?.[1] ?? "check";

/** Which sections a site gets: only those we have real content for. */
export function sectionTypes(p: BusinessProfile): SectionType[] {
  const types: SectionType[] = ["hero", "about"];
  if (p.offerings.length) types.push("offerings");
  if (p.services.length || p.differentiator) types.push("features");
  if (p.photos.length) types.push("gallery");
  if (p.testimonials.length) types.push("testimonials");
  types.push("visit", "footer");
  return types;
}

const sentence = (s?: string) => {
  const t = s?.trim();
  if (!t) return "";
  const capped = t.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  return /[.!?।]$/.test(capped) ? capped : `${capped}.`;
};

export function templateDoc(p: BusinessProfile, plan: VersionPlan): SiteDoc {
  const lang = p.siteLanguage ?? p.language;
  const c = COPY[lang];
  const known = (v: unknown) => v !== undefined && v !== null && v !== "";
  const hasSince = known(p.since) || known(p.yearsRunning);
  const where = known(p.city) ? "{{city}}" : "";
  const eyebrow = [where, known(p.since) ? (lang === "hi" ? "{{since}} से" : "since {{since}}") : ""].filter(Boolean).join(" · ") || undefined;
  // Version 1 uses the owner's own tagline if they gave one; the others try different angles.
  const headline = (plan.index === 0 && p.tagline?.trim()) || HEADLINES[lang][p.categoryKey ?? "other"][plan.index];
  const intro =
    lang === "hi"
      ? [`{{name}}${where ? `, ${where}` : ""}।`, hasSince && known(p.since) ? "{{yearsRunning}} साल से आपकी सेवा में।" : ""].filter(Boolean).join(" ")
      : [`{{name}}${where ? `, ${where}` : ""}.`, hasSince && known(p.since) ? "Serving you for {{yearsRunning}} years." : ""].filter(Boolean).join(" ");
  const subheadline = [p.differentiator ? sentence(p.differentiator) : "", intro].filter(Boolean).join(" ");

  const aboutBody =
    sentence(p.story) ||
    (lang === "hi"
      ? [known(p.since) ? `{{name}} {{since}} से ${where || "आपके शहर"} में है।` : `{{name}} ${where || "आपके शहर"} में है।`, p.customers ? `हमारे ग्राहक: ${p.customers}।` : ""].filter(Boolean).join(" ")
      : [known(p.since) ? `{{name}} has been part of ${where || "the neighbourhood"} since {{since}}.` : `{{name}} is part of ${where || "the neighbourhood"}.`, p.customers ? sentence(`We serve ${p.customers}`) : ""].filter(Boolean).join(" "));

  const featureItems = [
    ...(p.differentiator ? [{ title: lang === "hi" ? "हमारी ख़ासियत" : "What makes us different", text: sentence(p.differentiator), icon: iconFor(p.differentiator) }] : []),
    ...p.services.slice(0, 5).map((s) => ({ title: s.replace(/^\p{Ll}/u, (ch) => ch.toUpperCase()), text: lang === "hi" ? "पूछने के लिए WhatsApp कीजिए।" : "Ask us on WhatsApp for details.", icon: iconFor(s) })),
  ].slice(0, 6);

  const make: Record<SectionType, () => Section> = {
    hero: () => ({
      id: "hero",
      type: "hero",
      layout: plan.layout,
      content: {
        eyebrow,
        headline,
        subheadline,
        primaryCta: { label: c.whatsapp, action: "whatsapp" },
        secondaryCta: p.offerings.length ? { label: c.see, action: "offerings" } : { label: c.directions, action: "directions" },
      },
    }),
    about: () => ({ id: "about", type: "about", layout: plan.layout, content: { heading: c.about, body: aboutBody, highlights: (p.services.length ? p.services : plan.traits.vibeWords).slice(0, 3) } }),
    offerings: () => ({
      id: "offerings",
      type: "offerings",
      layout: plan.layout,
      content: { heading: c.offerings, descriptions: Object.fromEntries(p.offerings.filter((o) => o.note).map((o) => [o.id, o.note!])) },
    }),
    features: () => ({ id: "features", type: "features", layout: plan.layout, content: { heading: c.features, items: featureItems } }),
    gallery: () => ({ id: "gallery", type: "gallery", layout: plan.layout, content: { heading: c.gallery } }),
    testimonials: () => ({ id: "testimonials", type: "testimonials", layout: plan.layout, content: { heading: c.testimonials } }),
    visit: () => ({ id: "visit", type: "visit", layout: plan.layout, content: { heading: c.visit } }),
    footer: () => ({ id: "footer", type: "footer", layout: plan.layout === "C" ? "A" : plan.layout, content: { tagline: p.tagline?.trim() || (where ? `{{name}}, ${where}` : "{{name}}") } }),
  };
  // Owner's own words may contain facts ("since 1987", "kaju katli"): turn them into placeholders too.
  return tokeniseDoc({ direction: plan.label.en, theme: plan.theme, sections: sectionTypes(p).map((t) => make[t]()) }, p).doc;
}
