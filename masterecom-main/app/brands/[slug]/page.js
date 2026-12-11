import { notFound } from "next/navigation";
import Listing from "@/components/Listing";
import BrandMark from "@/components/BrandMark";
import { brands, getBrand, products } from "@/lib/services/catalog";
import { title } from "@/lib/brand";
import { loadCatalog } from "@/lib/data/live";
export const dynamic = "force-dynamic"; // always fresh from bloom-backend (new products, prices, stock)
export async function generateMetadata({ params }) { await loadCatalog(); const b = getBrand((await params).slug); return { title: title(b?.name || "Brand") }; }
export default async function Page({ params }) {
  await loadCatalog();
  const b = getBrand((await params).slug); if (!b) notFound();
  const list = products.filter(p => p.brandSlug === b.slug);
  const rated = list.filter(p => p.rating); const avg = rated.length ? (rated.reduce((a, p) => a + p.rating, 0) / rated.length).toFixed(1) : "–";
  return (
    <Listing eyebrow="BRAND" title={b.name} brand={b.slug} crumbs={[["Home", "/"], ["Brands", "/brands"], [b.name]]}>
      <div className="panel brand-hero" style={{ marginBottom: 28 }}>
        <BrandMark b={b} />
        <div style={{ flex: 1, minWidth: 240 }}><p className="lead" style={{ marginTop: 0 }}>{b.about}</p><p className="muted small" style={{ marginTop: 8 }}>Founded {b.since} · {list.length} products · {avg}★ average rating</p></div>
      </div>
    </Listing>
  );
}
