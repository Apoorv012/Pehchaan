import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import QRCode from "qrcode";
import { Suspense } from "react";
import { ShareLink } from "@/components/onboarding/done/ShareLink";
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
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-2xl items-center px-5 py-4">
          <Link href="/" className="text-sm font-semibold uppercase tracking-[0.2em] text-brand">
            Pehchaan
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-8 px-5 py-10">
        <div className="text-center">
          <p aria-hidden className="text-5xl">🎉</p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight">{t.title}</h1>
          <p className="mt-2 text-lg text-app-muted">{t.subtitle}</p>
        </div>

        <ShareLink url={url} name={name} lang={lang} />

        <Link href={`/dashboard/${id}`} className="block rounded-3xl border-2 border-brand bg-brand/5 p-5 text-center hover:bg-brand/10" data-agent="done.dashboard">
          <span className="text-lg font-semibold text-brand">{t.dashboard} →</span>
          <span className="mt-1 block text-app-muted">{t.dashboardHint}</span>
        </Link>

        <section className="flex flex-col items-center gap-5 rounded-3xl border-2 border-line bg-card p-6 text-center sm:flex-row sm:text-left" data-agent="done.qr">
          <div className="w-44 shrink-0 overflow-hidden rounded-2xl border border-line bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} />
          <div>
            <h2 className="text-xl font-semibold">{t.qrTitle}</h2>
            <p className="mt-1 text-app-muted">{t.qrHint}</p>
            <a href={png} download={`${biz.slug}-qr.png`} className="mt-4 inline-block rounded-full border-2 border-line px-5 py-2.5 font-semibold hover:border-brand" data-agent="done.downloadQr">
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
