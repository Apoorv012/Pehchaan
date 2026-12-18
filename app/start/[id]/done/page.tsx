import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import QRCode from "qrcode";
import { Suspense } from "react";
import { ShareLink } from "@/components/onboarding/done/ShareLink";
import { AppHeader } from "@/components/ui/AppHeader";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";

/** Where this request came from, so the link works on localhost, on the shop's Wi-Fi (phone testing) and on Vercel. */
async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.|\d+\.\d+\.\d+\.\d+)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

async function Done({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "published");
  const lang = biz.profile.language;
  const t = strings(lang).done;
  const url = `${await origin()}/s/${biz.slug}`;
  const qrOpts = { margin: 1, color: { dark: "#1F1A17", light: "#FFFFFF" } };
  const [svg, png] = await Promise.all([QRCode.toString(url, { ...qrOpts, type: "svg" }), QRCode.toDataURL(url, { ...qrOpts, width: 1024 })]);
  const name = biz.profile.name ?? "";

  return (
    <div className="flex min-h-screen flex-col" lang={lang}>
      <AppHeader wide={false} />
      <main className="page flex-1 space-y-6 py-12">
        <div className="text-center">
          <p aria-hidden className="text-5xl">🎉</p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">{t.title}</h1>
          <p className="mt-2 text-lg text-app-muted">{t.subtitle}</p>
        </div>

        <ShareLink url={url} name={name} lang={lang} />

        <Link href={`/dashboard/${id}`} className="card card-pad card-link flex items-center gap-4 !border-brand/40 bg-brand-soft hover:!border-brand" data-agent="done.dashboard">
          <span className="icon-tile bg-card">📊</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-brand">{t.dashboard}</span>
            <span className="mt-0.5 block text-sm text-app-muted">{t.dashboardHint}</span>
          </span>
          <span aria-hidden className="text-brand">→</span>
        </Link>
        <p className="text-center">
          <Link href="/sites" className="text-sm text-app-muted underline underline-offset-4 hover:text-app-ink" data-agent="done.mySites">
            {t.allSites}
          </Link>
        </p>

        <section className="card card-pad flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left" data-agent="done.qr">
          <div className="w-40 shrink-0 overflow-hidden rounded-lg border border-line bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />
          <div>
            <h2 className="text-lg font-semibold">{t.qrTitle}</h2>
            <p className="mt-1 text-app-muted">{t.qrHint}</p>
            <a href={png} download={`${biz.slug}-qr.png`} className="btn btn-secondary mt-4" data-agent="done.downloadQr">
              ⬇ {t.downloadQr}
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function Page({ params }: PageProps<"/start/[id]/done">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <Done params={params} />
    </Suspense>
  );
}
