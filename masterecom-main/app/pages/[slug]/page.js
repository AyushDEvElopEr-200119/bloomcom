import { notFound } from "next/navigation";
import { PageHead } from "@/components/ui";
import PageContent, { fillStore } from "@/components/PageContent";
import { title } from "@/lib/brand";
import { loadCatalog, getPage } from "@/lib/data/live";
export const dynamic = "force-dynamic";

/* Any page published in Supervision › Storefront › Pages, e.g. /pages/diwali-gift-guide */
async function find(slug) { await loadCatalog(); return getPage(slug); }
export async function generateMetadata({ params }) {
  const p = await find((await params).slug);
  return { title: p?.seoTitle ? fillStore(p.seoTitle) : title(p ? fillStore(p.title) : "Page"), description: p?.seoDesc || undefined };
}
export default async function Page({ params }) {
  const p = await find((await params).slug); if (!p) notFound();
  const t = fillStore(p.title);
  return (
    <main className="wrap page">
      <PageHead title={t} crumbs={[["Home", "/"], [t]]} />
      <article className="prose" style={{ maxWidth: 760, paddingBottom: 64 }}><PageContent text={p.content} /></article>
    </main>
  );
}
