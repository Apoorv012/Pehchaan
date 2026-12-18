"use client";

import { useState } from "react";
import { strings, type Lang } from "@/lib/i18n";

/** The live link with copy / open / WhatsApp, big enough to tap. */
export function ShareLink({ url, name, lang }: { url: string; name: string; lang: Lang }) {
  const t = strings(lang).done;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard blocked (http on a LAN address): select the text so a long-press copy works.
      document.getElementById("live-url")?.focus();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          id="live-url"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Website link"
          className="min-w-0 flex-1 rounded-full border-2 border-line bg-card px-5 py-3 text-lg font-medium"
          data-agent="done.url"
        />
        <button type="button" onClick={copy} className="rounded-full border-2 border-brand px-5 font-semibold text-brand hover:bg-brand/5" data-agent="done.copy">
          {copied ? `✓ ${t.copied}` : t.copy}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <a href={url} target="_blank" rel="noreferrer" className="rounded-full bg-brand px-6 py-4 text-center text-lg font-semibold text-white shadow-md transition hover:brightness-110" data-agent="done.open">
          {t.open} ↗
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(t.whatsappText(name, url))}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-full bg-[#25D366] px-6 py-4 text-center text-lg font-semibold text-white shadow-md transition hover:brightness-105"
          data-agent="done.whatsapp"
        >
          {t.whatsapp}
        </a>
      </div>
    </div>
  );
}
