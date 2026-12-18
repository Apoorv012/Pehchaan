import { connection } from "next/server";
import { Suspense } from "react";
import { backendConfig } from "@/lib/backend/client";
import { LookPicker } from "@/components/onboarding/look/LookPicker";
import { StepShell } from "@/components/onboarding/StepShell";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";
import { libraryFor } from "@/lib/style/library";

async function Look({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "look");
  const lang = biz.profile.language;
  const t = strings(lang).look;
  return (
    <StepShell lang={lang} step="look" title={t.title} subtitle={t.subtitle} wide>
      <LookPicker id={id} lang={lang} library={libraryFor(biz.profile.categoryKey)} siteLanguage={biz.profile.siteLanguage ?? lang} serverVoice={(await backendConfig()).voice} />
    </StepShell>
  );
}

export default function Page({ params }: PageProps<"/start/[id]/look">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <Look params={params} />
    </Suspense>
  );
}
