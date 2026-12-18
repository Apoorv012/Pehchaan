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
          className="input min-w-0 flex-1 font-medium"
          data-agent="done.url"
        />
        <button type="button" onClick={copy} className="btn btn-secondary !h-11" data-agent="done.copy">
          {copied ? `✓ ${t.copied}` : t.copy}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <a href={url} target="_blank" rel="noreferrer" className="btn btn-primary btn-lg" data-agent="done.open">
          {t.open} ↗
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(t.whatsappText(name, url))}`}
          target="_blank"
          rel="noreferrer"
          className="btn btn-whatsapp btn-lg"
          data-agent="done.whatsapp"
        >
          {t.whatsapp}
        </a>
      </div>
    </div>
  );
}
