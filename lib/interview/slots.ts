import type { Lang } from "@/lib/i18n";
import type { BusinessProfile } from "@/lib/profile/schema";

/**
 * What the "About you" interview covers. Name, address and phone are typed on the Basics step;
 * products and prices come from the Menu step. This step is for things better said than typed.
 */
export const TALK_SLOTS = ["since", "customers", "differentiator", "services", "hours", "story", "testimonials", "toneWords"] as const;
export type TalkSlot = (typeof TALK_SLOTS)[number];

/** Must be answered (or skipped twice) before the interview ends. */
export const REQUIRED_TALK: TalkSlot[] = ["customers", "differentiator", "hours"];

export type InputKind = "text" | "choice" | "multi" | "hours" | "year";

export type SlotSpec = {
  kind: InputKind;
  question: Record<Lang, string>;
  options?: Record<Lang, string[]>; // tap answers; free text is always allowed too
  why: string; // shown to the model: what this slot is for on the website
};

export const SLOTS: Record<TalkSlot, SlotSpec> = {
  since: {
    kind: "year",
    question: { en: "Which year did you start your business?", hi: "आपने अपना काम किस साल शुरू किया था?" },
    why: "Shows how long they've been trusted ('Since 1987').",
  },
  customers: {
    kind: "multi",
    question: { en: "Who usually comes to your shop?", hi: "आपकी दुकान पर ज़्यादातर कौन आता है?" },
    options: {
      en: ["Families from nearby", "Students", "Office workers", "Tourists", "Wedding & event orders", "Shops & businesses (bulk)"],
      hi: ["आस-पास के परिवार", "स्टूडेंट्स", "ऑफ़िस वाले", "पर्यटक", "शादी और फ़ंक्शन के ऑर्डर", "दुकानें और बिज़नेस (थोक)"],
    },
    why: "Decides who the website speaks to and what it highlights.",
  },
  differentiator: {
    kind: "multi",
    question: { en: "Why do customers choose you over other shops?", hi: "ग्राहक दूसरी दुकानों की जगह आपके पास क्यों आते हैं?" },
    options: {
      en: ["Best quality", "Fair prices", "Years of trust", "Fast service", "Special recipe or skill", "Friendly behaviour"],
      hi: ["सबसे अच्छी क्वालिटी", "सही दाम", "सालों का भरोसा", "जल्दी सर्विस", "ख़ास रेसिपी या हुनर", "अच्छा व्यवहार"],
    },
    why: "The main promise on the website's top banner.",
  },
  services: {
    kind: "multi",
    question: { en: "Do you offer any of these?", hi: "क्या आप इनमें से कुछ देते हैं?" },
    options: {
      en: ["Home delivery", "Bulk orders", "Custom orders", "UPI / online payment", "Booking on phone", "None of these"],
      hi: ["होम डिलीवरी", "थोक ऑर्डर", "कस्टम ऑर्डर", "UPI / ऑनलाइन पेमेंट", "फ़ोन पर बुकिंग", "इनमें से कुछ नहीं"],
    },
    why: "Extra services listed on the website.",
  },
  hours: {
    kind: "hours",
    question: { en: "When is your shop open?", hi: "आपकी दुकान कब खुली रहती है?" },
    why: "Opening hours on the website.",
  },
  story: {
    kind: "text",
    question: { en: "How did your shop start? Tell me in a few lines.", hi: "आपकी दुकान कैसे शुरू हुई? कुछ लाइनों में बताइए।" },
    why: "The 'About us' story.",
  },
  testimonials: {
    kind: "text",
    question: {
      en: "What do happy customers usually say about you? Any line you remember?",
      hi: "ख़ुश ग्राहक आपके बारे में क्या कहते हैं? कोई बात याद हो तो बताइए।",
    },
    why: "Customer quotes. Only use the owner's own words; never invent reviews.",
  },
  toneWords: {
    kind: "multi",
    question: { en: "How should your website talk to customers?", hi: "आपकी वेबसाइट ग्राहकों से कैसे बात करे?" },
    options: {
      en: ["Warm and friendly", "Respectful", "Fun", "Simple and direct", "Premium"],
      hi: ["अपनापन भरी", "आदर से", "मज़ेदार", "सीधी और सरल", "प्रीमियम"],
    },
    why: "The tone of all website copy.",
  },
};

/** Has the owner already given us this? */
export function slotFilled(p: BusinessProfile, slot: TalkSlot): boolean {
  switch (slot) {
    case "since":
      return Boolean(p.since || p.yearsRunning);
    case "hours":
      return Boolean(p.hours);
    case "story":
    case "customers":
    case "differentiator":
      return Boolean(p[slot]?.trim());
    default:
      return p[slot].length > 0;
  }
}
