import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { PageHead } from "@/components/ui";
import { brands, products } from "@/lib/services/catalog";
import { title } from "@/lib/brand";
import { loadCatalog } from "@/lib/data/live";
export const metadata = { title: title("Brands") };
export default async function Page() {
  await loadCatalog();
  return (
    <main className="wrap page">
      <PageHead eyebrow="BRANDS" title="Shop by brand" sub={`${brands.length} brands we stock, from independent studios to household names.`} crumbs={[["Home", "/"], ["Brands"]]} />
      <div className="grid-4">
        {brands.map(b => { const n = products.filter(p => p.brandSlug === b.slug).length; return (
          <Link key={b.slug} href={`/brands/${b.slug}`} className="brand-tile">
            <BrandMark b={b} /><b style={{ fontSize: 20 }}>{b.name}</b><p className="muted small">{b.about}</p><span className="small" style={{ fontWeight: 600 }}>{n} products →</span>
          </Link>); })}
      </div>
    </main>
  );
}
