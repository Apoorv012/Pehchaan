import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-20">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand">Pehchaan</p>
      <h1 className="mt-4 text-4xl font-semibold leading-tight sm:text-5xl">
        Your shop&apos;s website.
        <br />
        Just talk, we&apos;ll do the rest.
      </h1>
      <p className="mt-5 text-lg text-app-muted">
        Answer a few questions in Hindi or English, by voice, chat or taps. Pick what you like from three designs. Then an assistant keeps it
        running with you.
      </p>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/start" className="rounded-full bg-brand px-7 py-4 text-lg font-semibold text-white">
          Start, it&apos;s free
        </Link>
        <Link href="/s/meera-sweets" className="rounded-full border border-line px-7 py-4 text-lg font-semibold">
          See a finished site
        </Link>
        <Link href="/dashboard/demo" className="rounded-full border border-line px-7 py-4 text-lg font-semibold">
          Try the owner dashboard
        </Link>
      </div>
      <div className="mt-6 flex gap-4 text-sm text-app-muted">
        <span>Preview the 3 demo versions:</span>
        {[0, 1, 2].map((i) => (
          <Link key={i} href={`/preview/meera-sweets/${i}`} className="underline underline-offset-4">
            Version {i + 1}
          </Link>
        ))}
      </div>
    </main>
  );
}
