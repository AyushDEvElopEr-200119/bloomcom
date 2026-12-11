import Link from "next/link";
import { PageHead } from "@/components/ui";
import { brand, title } from "@/lib/brand";
import { brands, products, categories } from "@/lib/services/catalog";
import { loadCatalog, getPage } from "@/lib/data/live";
import PageContent from "@/components/PageContent";
export const metadata = { title: title("About us") };
const u = id => `https://images.unsplash.com/${id}?w=1400&q=80&auto=format&fit=crop`;
export default async function Page() {
  await loadCatalog();
  const about = getPage("about");
  const stats = [[`${products.length}+`, "Products"], [brands.length, "Partner brands"], [categories.length, "Categories"], ["1–2 days", "Metro delivery"]];
  return (
    <main className="wrap page">
      <PageHead eyebrow="ABOUT" title={`The story of ${brand.name}`} sub={`${brand.name} brings independent makers and trusted brands into one calm, fast store, with delivery across India.`} crumbs={[["Home", "/"], ["About us"]]} />
      <div className="moments" style={{ padding: "24px 0 64px" }}>
        <div className="moments-img"><img src={u("photo-1556761175-b413da4baf72")} alt="Our team at work" /></div>
        <div className="prose">
          {about ? <PageContent text={about.content} /> : <>{/* built-in text; Supervision › Storefront › Pages › "about" replaces it */}
            <h2>Why we started</h2>
            <p>Shopping online had become noisy. We wanted a store that feels considered: fewer, better products, honest prices, and service that treats every order like it matters.</p>
            <h2>What we promise</h2>
            <ul><li>Free delivery on orders over ₹499</li><li>30-day returns with free pickup</li><li>Real people on support, 6 days a week</li><li>Points on every order, worth real money</li></ul>
          </>}
          <p style={{ marginTop: 20 }}>{brand.name} runs on the Bloom commerce platform by {brand.company}.</p>
          <Link href="/shop" className="btn btn-dark">Start shopping</Link>
        </div>
      </div>
      <section className="wrap stats-band" style={{ padding: 0 }}>{stats.map(([n, l]) => <div key={l} className="stat-c"><strong>{n}</strong><span>{l}</span></div>)}</section>
      <div className="panel" id="careers" style={{ marginTop: 48 }}><h3>Careers</h3><p className="muted">We're a small team in Bengaluru. We hire for customer care, operations and engineering. Write to {brand.email} with the role in the subject line.</p></div>
    </main>
  );
}
