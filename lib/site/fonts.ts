import { DM_Serif_Display, Inter, Lora, Mukta, Nunito, Playfair_Display, Poppins, Rozha_One, Yatra_One } from "next/font/google";
import type { FontKey } from "./schema";

// A closed set of fonts the AI may choose from. Each one used by a site is a CSS variable.
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--f-playfair", display: "swap" });
const dmserif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--f-dmserif", display: "swap" });
const rozha = Rozha_One({ subsets: ["latin", "devanagari"], weight: "400", variable: "--f-rozha", display: "swap" });
const yatra = Yatra_One({ subsets: ["latin", "devanagari"], weight: "400", variable: "--f-yatra", display: "swap" });
const poppins = Poppins({ subsets: ["latin", "devanagari"], weight: ["400", "500", "600", "700"], variable: "--f-poppins", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--f-inter", display: "swap" });
const nunito = Nunito({ subsets: ["latin"], variable: "--f-nunito", display: "swap" });
const mukta = Mukta({ subsets: ["latin", "devanagari"], weight: ["400", "600", "700"], variable: "--f-mukta", display: "swap" });
const lora = Lora({ subsets: ["latin"], variable: "--f-lora", display: "swap" });

export const allFontVariables = [playfair, dmserif, rozha, yatra, poppins, inter, nunito, mukta, lora]
  .map((f) => f.variable)
  .join(" ");

export const FONT_LABELS: Record<FontKey, string> = {
  playfair: "Playfair Display",
  dmserif: "DM Serif Display",
  rozha: "Rozha One",
  yatra: "Yatra One",
  poppins: "Poppins",
  inter: "Inter",
  nunito: "Nunito",
  mukta: "Mukta",
  lora: "Lora",
};

export const fontVar = (k: FontKey) => `var(--f-${k})`;
