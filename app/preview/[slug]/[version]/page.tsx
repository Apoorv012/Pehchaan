import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteRenderer } from "@/components/SiteRenderer";
import { getBusinessBySlug } from "@/lib/data/business";

/** Full-page preview of one generated version (0, 1, 2) or the draft ("draft"). */
async function Preview({ params }: { params: Promise<{ slug: string; version: string }> }) {
  await connection();
  const { slug, version } = await params;
  const biz = await getBusinessBySlug(slug);
  if (!biz) notFound();
  const doc = version === "draft" ? biz.draft : biz.versions[Number(version)];
  if (!doc) notFound();
  return <SiteRenderer doc={doc} profile={biz.profile} />;
}

export default function Page({ params }: PageProps<"/preview/[slug]/[version]">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center">Loading…</div>}>
      <Preview params={params} />
    </Suspense>
  );
}
