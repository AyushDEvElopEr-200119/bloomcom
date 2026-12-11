import Link from "next/link";
import { notFound } from "next/navigation";
import Listing from "@/components/Listing";
import { categories, getCategory } from "@/lib/services/catalog";
import { title } from "@/lib/brand";
import { loadCatalog } from "@/lib/data/live";
export const dynamic = "force-dynamic"; // always fresh from bloom-backend (new products, prices, stock)
export async function generateMetadata({ params }) { await loadCatalog(); const c = getCategory((await params).cat); return { title: c?.seoTitle || title(c?.name || "Category"), description: c?.seoDesc || undefined }; }
export default async function Page({ params }) {
  await loadCatalog();
  const c = getCategory((await params).cat); if (!c) notFound();
  return (
    <Listing eyebrow="CATEGORY" title={c.name} cat={c.slug} crumbs={[["Home", "/"], ["Shop", "/shop"], [c.name]]}>
      <div className="sub-chips"><Link href={`/category/${c.slug}`} className="on">All {c.name}</Link>{c.subs.map(s => <Link key={s.slug} href={`/category/${c.slug}/${s.slug}`}>{s.name}</Link>)}</div>
    </Listing>
  );
}
