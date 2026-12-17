import { connection } from "next/server";
import { Suspense } from "react";
import { Chooser } from "@/components/onboarding/choose/Chooser";
import { Generating } from "@/components/onboarding/choose/Generating";
import { StepShell } from "@/components/onboarding/StepShell";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";

async function Choose({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "choose");
  const lang = biz.profile.language;
  const t = strings(lang).choose;
  const ready = biz.versions.length === 3;
  const customising = ready && biz.picks?.base !== undefined;
  return (
    <StepShell lang={lang} step="choose" title={customising ? t.customiseTitle : t.title} subtitle={ready ? (customising ? t.customiseSubtitle : t.subtitle) : undefined} wide>
      {ready ? <Chooser key={biz.versions[0].theme.name + biz.updatedAt} id={id} lang={lang} profile={biz.profile} versions={biz.versions} meta={biz.versionMeta ?? []} initialPicks={biz.picks ?? {}} /> : <Generating id={id} lang={lang} />}
    </StepShell>
  );
}

export default function Page({ params }: PageProps<"/start/[id]/choose">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <Choose params={params} />
    </Suspense>
  );
}
