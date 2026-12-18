import { connection } from "next/server";
import { Suspense } from "react";
import { backendConfig } from "@/lib/backend/client";
import { MenuBuilder } from "@/components/onboarding/menu/MenuBuilder";
import { StepShell } from "@/components/onboarding/StepShell";
import { loadStep } from "@/lib/data/onboarding";
import { strings } from "@/lib/i18n";
import { offeringsToItems } from "@/lib/menu/items";

async function Menu({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const biz = await loadStep(id, "menu");
  const lang = biz.profile.language;
  const t = strings(lang).menu;
  const category = biz.profile.category ?? (biz.profile.categoryKey ? strings("en").categories[biz.profile.categoryKey] : undefined);
  return (
    <StepShell lang={lang} step="menu" title={t.title} subtitle={t.subtitle}>
      <MenuBuilder id={id} lang={lang} category={category} initial={offeringsToItems(biz.profile.offerings)} serverVoice={(await backendConfig()).voice} />
    </StepShell>
  );
}

export default function Page({ params }: PageProps<"/start/[id]/menu">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <Menu params={params} />
    </Suspense>
  );
}
