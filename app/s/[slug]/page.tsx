import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SiteRenderer } from "@/components/SiteRenderer";
import { getBusinessBySlug } from "@/lib/data/business";

/** The owner's public website. Always fresh, so co-pilot edits appear on reload. */
async function PublishedSite({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const biz = await getBusinessBySlug(slug);
  if (!biz?.site) notFound();
  return <SiteRenderer doc={biz.site} profile={biz.profile} />;
}

export default function Page({ params }: PageProps<"/s/[slug]">) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-app-muted">Loading…</div>}>
      <PublishedSite params={params} />
    </Suspense>
  );
}
