import { vi } from "vitest";

/**
 * next/font/google only works inside the Next compiler. In tests, each font loader
 * returns a stub that keeps the CSS variable name we pass it.
 */
vi.mock("next/font/google", () => {
  const loader = (opts: { variable?: string }) => ({ className: "", variable: opts?.variable ?? "", style: { fontFamily: "stub" } });
  const names = ["DM_Serif_Display", "Inter", "Lora", "Mukta", "Nunito", "Playfair_Display", "Poppins", "Rozha_One", "Yatra_One"];
  return Object.fromEntries(names.map((n) => [n, loader]));
});
