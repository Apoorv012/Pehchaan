import { groupedHours, mapsUrl } from "@/lib/site/helpers";
import type { SectionOf } from "@/lib/site/schema";
import { CtaButton, Icon, SectionShell, type SectionProps } from "./shared";

type P = SectionProps<SectionOf<"visit">>;

/** Hours, address and phone all come straight from the profile, so co-pilot edits show up here at once. */

function HoursTable({ profile }: { profile: P["profile"] }) {
  return (
    <dl className="divide-y divide-[var(--muted)]/20">
      {groupedHours(profile).map((r) => (
        <div key={r.label} className="flex justify-between gap-6 py-2.5">
          <dt className="font-medium">{r.label}</dt>
          <dd className={r.closed ? "text-[var(--accent)]" : "text-[var(--muted)]"}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Address({ profile, onColour = false }: { profile: P["profile"]; onColour?: boolean }) {
  return (
    <div>
      <p className="text-lg">{profile.address}</p>
      {profile.landmark && <p className={`mt-1 ${onColour ? "opacity-75" : "text-[var(--muted)]"}`}>{profile.landmark}</p>}
    </div>
  );
}

function VisitA({ section, profile, theme }: P) {
  const c = section.content;
  return (
    <SectionShell id="visit" tone="surface">
      <h2 className="site-h2 text-center">{c.heading}</h2>
      {c.note && <p className="mt-3 text-center text-[var(--muted)]">{c.note}</p>}
      <div className="mx-auto mt-10 grid max-w-4xl gap-6 @3xl:grid-cols-2">
        <div className="rounded-[var(--radius)] bg-[var(--bg)] p-7">
          <h3 className="site-h3 flex items-center gap-2"><Icon name="clock" className="h-5 w-5 text-[var(--primary)]" /> Opening hours</h3>
          <div className="mt-4"><HoursTable profile={profile} /></div>
        </div>
        <div className="flex flex-col rounded-[var(--radius)] bg-[var(--bg)] p-7">
          <h3 className="site-h3 flex items-center gap-2"><Icon name="pin" className="h-5 w-5 text-[var(--primary)]" /> Address</h3>
          <div className="mt-4"><Address profile={profile} /></div>
          <div className="mt-auto flex flex-wrap gap-3 pt-6">
            <CtaButton cta={{ label: "Get directions", action: "directions" }} profile={profile} theme={theme} />
            <CtaButton cta={{ label: "Call", action: "call" }} profile={profile} theme={theme} variant="secondary" />
          </div>
        </div>
      </div>
    </SectionShell>
  );
}

function VisitB({ section, profile, theme }: P) {
  const c = section.content;
  return (
    <SectionShell id="visit">
      <h2 className="site-h2">{c.heading}</h2>
      {c.note && <p className="mt-3 text-[var(--muted)]">{c.note}</p>}
      <div className="mt-10 grid gap-10 border-t border-[var(--muted)]/20 pt-10 @3xl:grid-cols-3">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-[var(--primary)]">Hours</p>
          <div className="mt-3"><HoursTable profile={profile} /></div>
        </div>
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-[var(--primary)]">Address</p>
          <div className="mt-3"><Address profile={profile} /></div>
          <a href={mapsUrl(profile)} target="_blank" rel="noreferrer" className="mt-3 inline-block font-semibold text-[var(--primary)] underline underline-offset-4">Open in Maps</a>
        </div>
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-[var(--primary)]">Contact</p>
          <p className="mt-3 text-lg">{profile.phone}</p>
          <div className="mt-4"><CtaButton cta={{ label: "WhatsApp us", action: "whatsapp" }} profile={profile} theme={theme} /></div>
        </div>
      </div>
    </SectionShell>
  );
}

function VisitC({ section, profile, theme }: P) {
  const c = section.content;
  return (
    <SectionShell id="visit">
      <div className="grid overflow-hidden rounded-[var(--radius)] @3xl:grid-cols-2">
        <div className="bg-[var(--primary)] p-8 text-[var(--primary-text)] @2xl:p-12">
          <h2 className="site-h2">{c.heading}</h2>
          <div className="mt-6 text-lg"><Address profile={profile} onColour /></div>
          {c.note && <p className="mt-4 opacity-80">{c.note}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={mapsUrl(profile)} target="_blank" rel="noreferrer" className="site-btn bg-[var(--primary-text)] text-[var(--primary)]">
              <Icon name="pin" className="h-5 w-5" /> Directions
            </a>
            <CtaButton cta={{ label: "WhatsApp", action: "whatsapp" }} profile={profile} theme={theme} variant="secondary" />
          </div>
        </div>
        <div className="bg-[var(--surface)] p-8 @2xl:p-12">
          <h3 className="site-h3">When we&apos;re open</h3>
          <div className="mt-4"><HoursTable profile={profile} /></div>
        </div>
      </div>
    </SectionShell>
  );
}

export const Visit = { A: VisitA, B: VisitB, C: VisitC };
