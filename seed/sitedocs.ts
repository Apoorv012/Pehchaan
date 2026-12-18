import type { SiteDoc } from "@/lib/site/schema";

/**
 * Three versions of Meera Sweets, as the generator would produce them.
 * Used by demo mode (no API keys) and as few-shot examples for the generator.
 */

export const seedTraditional: SiteDoc = {
  direction: "Traditional & warm",
  theme: {
    name: "Marigold",
    palette: {
      bg: "#FFF8EC",
      surface: "#FBEBD0",
      text: "#3B1F14",
      muted: "#7A5A48",
      primary: "#8C1C13",
      primaryText: "#FFF8EC",
      accent: "#D99A1E",
    },
    fonts: { heading: "rozha", body: "lora" },
    radius: "soft",
    buttonStyle: "solid",
    spacing: "comfortable",
  },
  sections: [
    {
      id: "hero",
      type: "hero",
      layout: "A",
      content: {
        eyebrow: "Johari Bazaar, since {{since}}",
        headline: "Mithai the way Meera Devi made it",
        subheadline: "Pure desi ghee, no colours, recipes unchanged for {{yearsRunning}} years. Made fresh every morning in {{city}}.",
        primaryCta: { label: "Order on WhatsApp", action: "whatsapp" },
        secondaryCta: { label: "See our sweets", action: "offerings" },
      },
    },
    {
      id: "about",
      type: "about",
      layout: "A",
      content: {
        heading: "Three generations, one recipe",
        body: "Meera Devi opened a small counter in Johari Bazaar in {{since}}. Today her son Rakesh runs the shop, and the {{offering:o1}} is still rolled by hand every morning from her recipe.",
        highlights: ["Pure desi ghee", "No added colours", "Made fresh daily"],
      },
    },
    {
      id: "offerings",
      type: "offerings",
      layout: "A",
      content: {
        heading: "From our kitchen",
        intro: "Prices are for the shop counter. Call us for bulk rates.",
        descriptions: {
          o1: "Our most loved sweet, rolled thin and cut by hand.",
          o2: "Crisp honeycomb {{offering:o2}}, soaked and topped with rabdi.",
          o3: "Tiny boondi pearls bound in ghee.",
          o4: "Soft discs in chilled saffron milk.",
          o5: "Flaky kachori with a sweet mawa filling.",
          o6: "Packed the way you want for weddings and festivals.",
        },
      },
    },
    {
      id: "features",
      type: "features",
      layout: "A",
      content: {
        heading: "For your celebrations",
        items: [
          { title: "Wedding orders", text: "Hundreds of boxes, packed and delivered on time.", icon: "gift" },
          { title: "Home delivery", text: "Within 5 km of Johari Bazaar.", icon: "truck" },
          { title: "Custom packing", text: "Your names, your colours, your boxes.", icon: "box" },
        ],
      },
    },
    { id: "gallery", type: "gallery", layout: "A", content: { heading: "From our counter" } },
    {
      id: "testimonials",
      type: "testimonials",
      layout: "A",
      content: { heading: "What families say" },
    },
    {
      id: "visit",
      type: "visit",
      layout: "A",
      content: { heading: "Come visit us", note: "Right across from the Hawa Mahal bus stop." },
    },
    { id: "footer", type: "footer", layout: "A", content: { tagline: "Pure desi ghee mithai since {{since}}" } },
  ],
};

export const seedModern: SiteDoc = {
  direction: "Clean & modern",
  theme: {
    name: "Clean slate",
    palette: {
      bg: "#FFFFFF",
      surface: "#F5F3EF",
      text: "#1C1C1C",
      muted: "#6B6B6B",
      primary: "#E07A1F",
      primaryText: "#FFFFFF",
      accent: "#2F6B4F",
    },
    fonts: { heading: "poppins", body: "inter" },
    radius: "round",
    buttonStyle: "pill",
    spacing: "airy",
  },
  sections: [
    {
      id: "hero",
      type: "hero",
      layout: "B",
      content: {
        eyebrow: "{{name}}, {{city}}",
        headline: "Fresh mithai, every single morning",
        subheadline: "{{offering:o1}}, {{offering:o2}} and ladoo in pure desi ghee. Order on WhatsApp or drop by Johari Bazaar.",
        primaryCta: { label: "Chat on WhatsApp", action: "whatsapp" },
        secondaryCta: { label: "Get directions", action: "directions" },
      },
    },
    {
      id: "about",
      type: "about",
      layout: "B",
      content: {
        heading: "Simple ingredients. Nothing hidden.",
        body: "We use only pure desi ghee and never add colours. The recipes haven't changed since {{since}}, and everything is made in our own kitchen each day.",
        highlights: ["Since {{since}}", "Desi ghee only", "No colours"],
      },
    },
    {
      id: "offerings",
      type: "offerings",
      layout: "B",
      content: {
        heading: "Menu",
        descriptions: {
          o1: "Hand-cut, made fresh daily.",
          o2: "A {{city}} festival favourite.",
          o3: "Soft, small-batch ladoo.",
          o4: "Chilled saffron milk.",
          o5: "Sweet mawa, flaky crust.",
          o6: "Bulk and custom orders welcome.",
        },
      },
    },
    {
      id: "features",
      type: "features",
      layout: "B",
      content: {
        heading: "Ordering made easy",
        items: [
          { title: "Bulk orders", text: "Weddings, offices, festivals.", icon: "gift" },
          { title: "Delivery", text: "Within 5 km.", icon: "truck" },
          { title: "Gift packing", text: "Custom boxes on request.", icon: "box" },
        ],
      },
    },
    { id: "testimonials", type: "testimonials", layout: "B", content: { heading: "Reviews" } },
    { id: "visit", type: "visit", layout: "B", content: { heading: "Visit the shop" } },
    { id: "footer", type: "footer", layout: "B", content: { tagline: "Fresh mithai, every morning." } },
  ],
};

export const seedFestive: SiteDoc = {
  direction: "Bold & festive",
  theme: {
    name: "Rani pink",
    palette: {
      bg: "#2A0A1F",
      surface: "#3D1230",
      text: "#FFF1E6",
      muted: "#E3B9C9",
      primary: "#F4B400",
      primaryText: "#2A0A1F",
      accent: "#E0457B",
    },
    fonts: { heading: "yatra", body: "nunito" },
    radius: "round",
    buttonStyle: "pill",
    spacing: "comfortable",
  },
  sections: [
    {
      id: "hero",
      type: "hero",
      layout: "C",
      content: {
        eyebrow: "Every celebration in {{city}}",
        headline: "Make it sweeter with Meera",
        subheadline: "Weddings, Diwali, Teej or a Sunday with family: pure desi ghee mithai from Johari Bazaar since {{since}}.",
        primaryCta: { label: "Book a wedding order", action: "whatsapp" },
        secondaryCta: { label: "Call the shop", action: "call" },
      },
    },
    {
      id: "about",
      type: "about",
      layout: "C",
      content: {
        heading: "Our story",
        body: "It began with Meera Devi's {{offering:o1}} in {{since}}. Thirty-nine years and thousands of weddings later, her family still makes every sweet the same way.",
        highlights: ["{{yearsRunning}} years", "Thousands of weddings", "One family recipe"],
      },
    },
    {
      id: "offerings",
      type: "offerings",
      layout: "C",
      content: {
        heading: "Celebration favourites",
        intro: "Ask about festival specials.",
        descriptions: {
          o1: "The star of every wedding box.",
          o2: "The taste of Teej.",
          o3: "Shubh aarambh, the classic way.",
          o4: "Cool, creamy, saffron-rich.",
          o5: "{{city}}'s sweet kachori.",
          o6: "Boxes as grand as your guest list.",
        },
      },
    },
    {
      id: "features",
      type: "features",
      layout: "C",
      content: {
        heading: "We handle the sweets, you enjoy the shaadi",
        items: [
          { title: "Bulk wedding orders", text: "Packed and delivered on your date.", icon: "gift" },
          { title: "Custom gift boxes", text: "Your names, your colours.", icon: "box" },
          { title: "Home delivery", text: "Anywhere within 5 km.", icon: "truck" },
        ],
      },
    },
    { id: "gallery", type: "gallery", layout: "C", content: { heading: "From our counter" } },
    { id: "testimonials", type: "testimonials", layout: "C", content: { heading: "Shaadi stories" } },
    { id: "visit", type: "visit", layout: "C", content: { heading: "Find us in Johari Bazaar" } },
    { id: "footer", type: "footer", layout: "A", content: { tagline: "Every celebration, sweeter." } },
  ],
};

export const seedSiteDocs = [seedTraditional, seedModern, seedFestive];
