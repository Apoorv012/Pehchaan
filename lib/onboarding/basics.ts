import { CATEGORY_KEYS, type BusinessProfile, type CategoryKey } from "@/lib/profile/schema";
import { normaliseIndianMobile } from "@/lib/profile/phone";

/**
 * The Basics form: facts we never want misheard, so the owner types them.
 * Pure function so it can be unit-tested; the server action just calls it.
 */

export type BasicsField = "name" | "category" | "phone" | "whatsapp" | "address" | "city";
export type BasicsInput = Record<string, string | undefined>;
export type BasicsResult =
  | { ok: true; patch: Partial<BusinessProfile> }
  | { ok: false; errors: Partial<Record<BasicsField, true>> };

const clean = (s?: string) => (s ?? "").replace(/\s+/g, " ").trim();
const isOn = (v?: string) => v === "on" || v === "true";

export function parseBasics(input: BasicsInput): BasicsResult {
  const errors: Partial<Record<BasicsField, true>> = {};
  const name = clean(input.name);
  const categoryKey = input.categoryKey as CategoryKey | undefined;
  const categoryText = clean(input.category);
  const phone = normaliseIndianMobile(input.phone ?? "");
  const whatsappSame = isOn(input.whatsappSame);
  const whatsapp = whatsappSame ? phone : normaliseIndianMobile(input.whatsapp ?? "");
  const address = clean(input.address);
  const city = clean(input.city);

  if (!name) errors.name = true;
  if (!categoryKey || !CATEGORY_KEYS.includes(categoryKey) || (categoryKey === "other" && !categoryText)) errors.category = true;
  if (!phone) errors.phone = true;
  // A missing separate WhatsApp number is fine (some shops have none); a mistyped one is not.
  if (!whatsappSame && clean(input.whatsapp) && !whatsapp) errors.whatsapp = true;
  if (!address) errors.address = true;
  if (!city) errors.city = true;
  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    patch: {
      name,
      categoryKey,
      category: categoryText || undefined,
      ownerName: clean(input.ownerName) || undefined,
      showOwnerName: isOn(input.showOwnerName),
      phone: phone!,
      whatsapp: whatsapp ?? undefined,
      address,
      city,
      landmark: clean(input.landmark) || undefined,
    },
  };
}
