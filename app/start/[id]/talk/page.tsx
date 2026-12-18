import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { backendConfig } from "@/lib/backend/client";
import { StepShell } from "@/components/onboarding/StepShell";
import { TalkChat } from "@/components/onboarding/talk/TalkChat";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";
import { getTalk } from "../../talk-actions";

async function Talk({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "talk");
  const talk = await getTalk(id);
  if (!talk) notFound();
  const lang = biz.profile.language;
  const t = strings(lang).talk;
  return (
    <StepShell lang={lang} step="talk" title={t.title} subtitle={t.subtitle}>
      <TalkChat id={id} lang={lang} initial={talk} serverVoice={(await backendConfig()).voice} />
    </StepShell>
  );
}

export default function Page({ params }: PageProps<"/start/[id]/talk">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <Talk params={params} />
    </Suspense>
  );
}
