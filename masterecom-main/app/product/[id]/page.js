import { title } from "@/lib/brand";
import { notFound } from "next/navigation";
import { products, getProduct } from "@/lib/products";
import ProductDetail from "@/components/ProductDetail";
import { loadCatalog } from "@/lib/data/live";
export const dynamic = "force-dynamic"; // always fresh from bloom-backend (new products, prices, stock)
export async function generateMetadata({ params }) { await loadCatalog();
  const p = getProduct((await params).id); if (!p) return { title: "Not found" };
  const description = p.seoDesc || String(p.desc || "").slice(0, 160);
  return { title: p.seoTitle || title(p.name), description, openGraph: { title: p.seoTitle || p.name, description, images: p.img ? [p.img] : undefined } };
}
export default async function Page({ params }) {
  await loadCatalog();
  const p = getProduct((await params).id); if (!p) notFound();
  return <ProductDetail id={p.id} />;
}
