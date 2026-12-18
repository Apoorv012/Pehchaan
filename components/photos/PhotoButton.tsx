"use client";

import { useRef, useState } from "react";
import { uploadPhoto } from "@/lib/client/uploadPhoto";
import { strings, type Lang } from "@/lib/i18n";

/**
 * Pick a photo (camera or gallery on a phone), resize it in the browser and store it.
 * Clicks don't bubble: it often sits on top of something else that is clickable.
 */
export function PhotoButton({
  businessId,
  lang,
  has,
  onPhoto,
  variant = "pill",
  src,
  label,
  agent,
}: {
  businessId: string;
  lang: Lang;
  has: boolean;
  onPhoto: (url: string | null) => void | Promise<void>;
  variant?: "pill" | "thumb" | "tile";
  src?: string;
  label?: string;
  agent?: string;
}) {
  const t = strings(lang).photos;
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function pick(file: File | undefined) {
    if (!file) return;
    setState("busy");
    const url = await uploadPhoto(businessId, file);
    if (!url) return setState("failed");
    await onPhoto(url);
    setState("idle");
  }

  const open = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    input.current?.click();
  };
  const busy = state === "busy";
  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      className="hidden"
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        void pick(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );
  const error = state === "failed" && (
    <span role="alert" className="mt-1 block text-sm font-medium text-[#c81e3a]">
      {t.failed}
    </span>
  );

  if (variant === "thumb") {
    return (
      <span className="relative shrink-0">
        {fileInput}
        <button
          type="button"
          onClick={open}
          disabled={busy}
          aria-label={`${has ? t.change : t.add}${label ? `: ${label}` : ""}`}
          title={has ? t.change : t.add}
          data-agent={agent}
          className={`grid h-11 w-11 place-items-center overflow-hidden rounded-lg border text-lg ${has ? "border-line" : "border-dashed border-line text-app-muted hover:border-brand hover:text-brand"} ${busy ? "animate-pulse" : ""}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {has && src ? <img src={src} alt="" className="h-full w-full object-cover" /> : <span aria-hidden>📷</span>}
        </button>
        {has && !busy && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void onPhoto(null);
            }}
            aria-label={t.remove}
            title={t.remove}
            className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-app-ink text-xs text-white"
          >
            ×
          </button>
        )}
        {state === "failed" && <span role="alert" className="sr-only">{t.failed}</span>}
      </span>
    );
  }

  if (variant === "tile") {
    return (
      <div className="space-y-2">
        {fileInput}
        <button
          type="button"
          onClick={open}
          disabled={busy}
          data-agent={agent}
          className={`relative block aspect-[4/3] w-full overflow-hidden rounded-lg border ${has ? "border-line" : "border-dashed border-line hover:border-brand"} ${busy ? "animate-pulse" : ""}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {has && src ? <img src={src} alt={label ?? ""} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-4xl text-app-muted" aria-hidden>📷</span>}
          <span className="absolute inset-x-2 bottom-2 rounded-md bg-black/65 px-3 py-1.5 text-center text-sm font-medium text-white backdrop-blur-sm">{busy ? t.uploading : has ? t.change : t.add}</span>
        </button>
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium">{label}</p>
          {has && !busy && (
            <button type="button" onClick={() => void onPhoto(null)} className="shrink-0 text-sm text-app-muted underline underline-offset-4 hover:text-[#c81e3a]">
              {t.remove}
            </button>
          )}
        </div>
        {error}
      </div>
    );
  }

  return (
    <span className="inline-flex flex-col items-start">
      {fileInput}
      <span className="inline-flex gap-1.5">
        <button
          type="button"
          onClick={open}
          disabled={busy}
          data-agent={agent}
          className="rounded-full bg-white/95 px-4 py-2 font-[family-name:var(--font-geist-sans)] text-sm font-semibold text-black shadow-lg ring-1 ring-black/10 hover:bg-white disabled:opacity-80"
        >
          📷 {busy ? t.uploading : has ? t.change : t.add}
        </button>
        {has && !busy && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void onPhoto(null);
            }}
            aria-label={t.remove}
            title={t.remove}
            className="rounded-full bg-white/95 px-3 py-2 text-sm font-semibold text-black shadow-lg ring-1 ring-black/10 hover:bg-white"
          >
            ×
          </button>
        )}
      </span>
      {state === "failed" && (
        <span role="alert" className="mt-1 rounded-full bg-red-700 px-3 py-1 text-xs font-semibold text-white">
          {t.failed}
        </span>
      )}
    </span>
  );
}
