import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Editor } from "@/components/editor/Editor";
import { guardPage } from "@/lib/auth/owner";
import { getDashboard } from "@/lib/data/dashboard";
import { uiLang } from "@/lib/i18n/server";
import { stepPath } from "@/lib/onboarding/steps";

/** Edit a published site's design: layouts, order, colours, photos, and the AI change box. */
async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const data = await getDashboard(id);
  if (!data) notFound();
  const { biz } = data;
  const bizId = String(biz._id);
  await guardPage(bizId, biz.owner, biz.isDemo, `/dashboard/${id}/edit`);
  if (biz.status !== "published" || !biz.site) redirect(stepPath(bizId, biz.status));
  const themes = [biz.site.theme, ...(biz.versions ?? []).map((v) => v.theme)];
  return <Editor id={bizId} lang={await uiLang(biz.profile.language)} profile={biz.profile} site={biz.site} themes={themes} siteUrl={`/s/${biz.slug}`} />;
}

export default function Page({ params }: PageProps<"/dashboard/[id]/edit">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">…</div>}>
      <EditPage params={params} />
    </Suspense>
  );
}
