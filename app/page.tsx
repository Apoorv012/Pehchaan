import Link from "next/link";
import { AppHeader } from "@/components/ui/AppHeader";

const STEPS = [
  { icon: "🎙️", tone: "bg-brand-soft", title: "Talk", text: "Tell us about your shop the way you'd tell a customer. Speak, type or tap." },
  { icon: "🎨", tone: "bg-[#ffe8f1]", title: "Pick", text: "We make three designs. Keep the parts you like from each one." },
  { icon: "📲", tone: "bg-[#e3f6ea]", title: "Share", text: "Get a link, a QR code for your counter and a WhatsApp message." },
];

const DEMOS = [
  { href: "/s/meera-sweets", icon: "🌐", tone: "bg-[#e5f4fb]", title: "A finished website", text: "Meera Sweets, made in about 10 minutes." },
  { href: "/dashboard/demo", icon: "📊", tone: "bg-brand-soft", title: "The owner dashboard", text: "Change prices and hours by voice." },
  { href: "/preview/meera-sweets/0", icon: "✨", tone: "bg-[#fff2d9]", title: "The 3 designs", text: "See the versions an owner chooses from." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader>
        <Link href="/sites" className="btn btn-ghost btn-sm" data-agent="home.mySites">
          My websites
        </Link>
        <Link href="/start" className="btn btn-primary btn-sm">
          Start free
        </Link>
      </AppHeader>

      <main className="flex-1">
        {/* Hero */}
        <section className="page page-wide grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="badge badge-brand">Hindi or English · voice, chat or taps</span>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
              Your shop&apos;s website.
              <br />
              <span className="gradient-text">Just talk.</span>
            </h1>
            <p className="mt-2 text-xl text-app-muted" lang="hi">
              बस बोलिए, वेबसाइट हम बनाएँगे।
            </p>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-app-muted">
              Answer a few questions. Pick what you like from three designs. Then an assistant keeps your website up to date with you.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/start" className="btn btn-primary btn-lg">
                Start, it&apos;s free
                <span aria-hidden>→</span>
              </Link>
              <Link href="/s/meera-sweets" className="btn btn-secondary btn-lg">
                See a finished site
              </Link>
            </div>
            <p className="mt-6 text-sm text-app-muted">About 10 minutes · No typing needed · Share on WhatsApp</p>
          </div>

          {/* What talking to Pehchaan looks like */}
          <div className="card overflow-hidden shadow-[var(--shadow-md)]">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <span className="size-2.5 rounded-full bg-[#ff5f57]" />
              <span className="size-2.5 rounded-full bg-[#febc2e]" />
              <span className="size-2.5 rounded-full bg-[#28c840]" />
              <span className="ml-2 text-sm font-medium text-app-muted">Talking with Pehchaan</span>
              <span className="badge badge-green ml-auto">● Listening</span>
            </div>
            <div className="space-y-3 p-5">
              <p className="w-fit max-w-[85%] rounded-xl rounded-bl-sm bg-[#f3f3f6] px-4 py-2.5">What&apos;s your shop called?</p>
              <p className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-brand px-4 py-2.5 text-white">Meera Sweets, near Johari Bazaar</p>
              <p className="w-fit max-w-[85%] rounded-xl rounded-bl-sm bg-[#f3f3f6] px-4 py-2.5" lang="hi">
                आपकी सबसे मशहूर मिठाई कौन सी है?
              </p>
              <p className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-brand px-4 py-2.5 text-white" lang="hi">
                काजू कतली और घेवर
              </p>
            </div>
            <div className="grid grid-cols-3 border-t border-line text-center">
              {[
                ["Visits", "312", "text-brand"],
                ["WhatsApp taps", "41", "text-accent-green"],
                ["Calls", "18", "text-accent-pink"],
              ].map(([label, n, tone]) => (
                <div key={label} className="border-line px-3 py-4 [&:not(:last-child)]:border-r">
                  <p className={`text-2xl font-semibold tracking-tight ${tone}`}>{n}</p>
                  <p className="mt-0.5 text-xs text-app-muted">{label} this week</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-y border-line bg-card">
          <div className="page page-wide py-16 sm:py-20">
            <p className="eyebrow">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Three steps. No computer skills needed.</h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {STEPS.map((s, i) => (
                <div key={s.title} className="card card-pad">
                  <div className="flex items-center justify-between">
                    <span className={`icon-tile ${s.tone}`}>{s.icon}</span>
                    <span className="text-sm font-medium text-app-subtle">0{i + 1}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1.5 leading-relaxed text-app-muted">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Demos */}
        <section className="page page-wide py-16 sm:py-20">
          <p className="eyebrow">See it working</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Try the demo shop</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {DEMOS.map((d) => (
              <Link key={d.href} href={d.href} className="card card-pad card-link group flex flex-col">
                <span className={`icon-tile ${d.tone}`}>{d.icon}</span>
                <h3 className="mt-5 font-semibold">{d.title}</h3>
                <p className="mt-1 text-app-muted">{d.text}</p>
                <span className="mt-4 text-sm font-medium text-brand">
                  Open <span className="inline-block transition group-hover:translate-x-0.5">→</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="page page-wide flex h-16 items-center justify-between text-sm text-app-muted">
          <span>Pehchaan · Made in India</span>
          <Link href="/sites" className="hover:text-app-ink">
            My websites
          </Link>
        </div>
      </footer>
    </div>
  );
}
