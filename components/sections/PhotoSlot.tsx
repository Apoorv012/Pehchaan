"use client";

import { createContext, useContext, useState } from "react";
import { PhotoButton } from "@/components/photos/PhotoButton";
import type { Lang } from "@/lib/i18n";

/** Which photo a slot shows: one of the shop's photos (0 main, 1 story, 2+ gallery) or an item's photo. */
export type PhotoTarget = { shop: number } | { item: string };

/** Present only where the owner is editing their site (Choose, dashboard): each photo gets a change button. */
export const PhotoEditContext = createContext<{
  businessId: string;
  lang: Lang;
  onPhoto: (target: PhotoTarget, url: string | null) => Promise<void>;
} | null>(null);

export function PhotoSlot({
  label,
  src,
  className = "",
  tone = "primary",
  target,
}: {
  label?: string;
  src?: string;
  className?: string;
  tone?: "primary" | "accent";
  target?: PhotoTarget;
}) {
  const edit = useContext(PhotoEditContext);
  // Shows a new photo straight away, before the saved profile comes back.
  const [local, setLocal] = useState<{ for?: string; url: string | null } | null>(null);
  const shown = local && local.for === src ? local.url || undefined : src || undefined;

  const picture = shown ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={shown} alt={label ?? ""} className={`h-full w-full object-cover ${className}`} />
  ) : (
    <Placeholder label={label} className={className} tone={tone} />
  );
  if (!edit || !target) return picture;
  return (
    <div className="relative h-full w-full">
      {picture}
      <div className="absolute inset-x-0 bottom-4 z-[4] flex justify-center px-2">
        <PhotoButton
          businessId={edit.businessId}
          lang={edit.lang}
          has={!!shown}
          agent={"shop" in target ? `photo.shop.${target.shop}` : `photo.item.${target.item}`}
          onPhoto={async (url) => {
            setLocal({ for: src, url });
            await edit.onPhoto(target, url);
          }}
        />
      </div>
    </div>
  );
}

function Placeholder({ label, className, tone }: { label?: string; className: string; tone: "primary" | "accent" }) {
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
      {label && <span className="m-3 rounded-full bg-[var(--bg)]/80 px-3 py-1 text-xs font-medium text-[var(--muted)] backdrop-blur">{label}</span>}
    </div>
  );
}
