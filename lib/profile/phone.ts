/**
 * Indian mobile numbers, typed any way people type them:
 * "98290 00000", "+91-9829000000", "09829000000", "919829000000".
 * Returns "+91 98290 00000", or null if it isn't a valid Indian mobile number.
 */
export function normaliseIndianMobile(input: string): string | null {
  let d = (input ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
}

/** Why a typed number isn't a valid Indian mobile yet, so the form can say exactly what to fix. */
export type PhoneProblem = { kind: "digits"; digits: number } | { kind: "start" };

export function phoneProblem(input: string): PhoneProblem | null {
  if (normaliseIndianMobile(input)) return null;
  let d = (input ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10) return { kind: "digits", digits: d.length };
  return { kind: "start" };
}
