import Link from "next/link";
import { notFound } from "next/navigation";
import Listing from "@/components/Listing";
import { categories, getCategory } from "@/lib/services/catalog";
import { title } from "@/lib/brand";
import { loadCatalog } from "@/lib/data/live";
export const dynamic = "force-dynamic"; // always fresh from bloom-backend (new products, prices, stock)
export async function generateMetadata({ params }) { await loadCatalog(); const { cat, sub } = await params; const s = getCategory(cat)?.subs.find(x => x.slug === sub); return { title: title(s?.name || "Category") }; }
export default async function Page({ params }) {
  await loadCatalog();
  const { cat, sub } = await params;
  const c = getCategory(cat); const s = c?.subs.find(x => x.slug === sub); if (!s) notFound();
  return (
    <Listing eyebrow={c.name.toUpperCase()} title={s.name} cat={c.slug} subcat={s.slug} crumbs={[["Home", "/"], ["Shop", "/shop"], [c.name, `/category/${c.slug}`], [s.name]]}>
      <div className="sub-chips"><Link href={`/category/${c.slug}`}>All {c.name}</Link>{c.subs.map(x => <Link key={x.slug} href={`/category/${c.slug}/${x.slug}`} className={x.slug === s.slug ? "on" : ""}>{x.name}</Link>)}</div>
    </Listing>
  );
}
