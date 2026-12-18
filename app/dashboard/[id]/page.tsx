import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { backendConfig } from "@/lib/backend/client";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { guardPage } from "@/lib/auth/owner";
import { getDashboard } from "@/lib/data/dashboard";
import { uiLang } from "@/lib/i18n/server";
import { stepPath } from "@/lib/onboarding/steps";

/** The owner's home after publishing: change anything by tapping, or by asking the co-pilot. */
async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const data = await getDashboard(id);
  if (!data) notFound();
  const { biz, stats } = data;
  const bizId = String(biz._id);
  await guardPage(bizId, biz.owner, biz.isDemo, `/dashboard/${id}`);
  if (biz.status !== "published") redirect(stepPath(bizId, biz.status));
  return (
    <Dashboard
      id={bizId}
      lang={await uiLang(biz.profile.language)}
      profile={biz.profile}
      site={biz.site}
      stats={stats}
      siteUrl={`/s/${biz.slug}`}
      version={String(biz.updatedAt)}
      serverVoice={(await backendConfig()).voice}
      isDemo={biz.isDemo}
    />
  );
}

export default function Page({ params }: PageProps<"/dashboard/[id]">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <DashboardPage params={params} />
    </Suspense>
  );
}
