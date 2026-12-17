import { connection } from "next/server";
import { Suspense } from "react";
import { BasicsForm } from "@/components/onboarding/BasicsForm";
import { StepShell } from "@/components/onboarding/StepShell";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";

async function Basics({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "basics");
  const lang = biz.profile.language;
  const t = strings(lang).basics;
  return (
    <StepShell lang={lang} step="basics" title={t.title} subtitle={t.subtitle}>
      <BasicsForm id={id} lang={lang} profile={biz.profile} />
    </StepShell>
  );
}

export default function Page({ params }: PageProps<"/start/[id]/basics">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <Basics params={params} />
    </Suspense>
  );
}
