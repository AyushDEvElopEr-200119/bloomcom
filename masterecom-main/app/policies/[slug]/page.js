import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/ui";
import PageContent, { fillStore, updatedOf } from "@/components/PageContent";
import { policies, getPolicy } from "@/lib/data/policies";
import { brand, title } from "@/lib/brand";
import { loadCatalog, getPage, site } from "@/lib/data/live";
export const dynamic = "force-dynamic"; // text comes from Supervision › Storefront › Pages

/* A policy from Supervision when it's published there, otherwise the built-in template. */
const POLICY_SLUGS = policies.map(p => p.slug);
async function find(slug) {
  await loadCatalog();
  const live = getPage(slug);
  if (live) return { slug, title: fillStore(live.title), text: live.content, updated: updatedOf(live.content, new Date(live.updatedAt).toLocaleDateString("en-IN", { dateStyle: "long" })), seoTitle: live.seoTitle, seoDesc: live.seoDesc };
  if (site.pages) return null; // connected: an unpublished or deleted page is not shown
  const p = getPolicy(slug);
  return p && { slug, title: p.title, sections: p.sections, updated: p.updated };
}
export async function generateMetadata({ params }) {
  const p = await find((await params).slug);
  return { title: p?.seoTitle ? fillStore(p.seoTitle) : title(p?.title || "Policy"), description: p?.seoDesc || undefined };
}
export default async function Page({ params }) {
  const p = await find((await params).slug); if (!p) notFound();
  const nav = site.pages ? POLICY_SLUGS.map(s => getPage(s)).filter(Boolean).map(x => ({ slug: x.slug, title: fillStore(x.title) })) : policies;
  return (
    <main className="wrap page">
      <PageHead eyebrow="POLICIES" title={p.title} sub={`Last updated ${p.updated}`} crumbs={[["Home", "/"], ["Policies"], [p.title]]} />
      <div className="policy">
        <nav className="policy-nav" aria-label="Policies">{nav.map(x => <Link key={x.slug} href={`/policies/${x.slug}`} className={x.slug === p.slug ? "on" : ""} aria-current={x.slug === p.slug ? "page" : undefined}>{x.title}</Link>)}</nav>
        <article className="prose">
          {p.text ? <PageContent text={p.text} /> : p.sections.map(([h, paras]) => <section key={h}><h2>{h}</h2>{paras.map((t, i) => <p key={i}>{t}</p>)}</section>)}
          <h2>Questions?</h2><p>Write to <a href={`mailto:${brand.email}`} className="link-btn">{brand.email}</a> or <Link href="/contact" className="link-btn">contact us</Link>.</p>
          <p className="muted small" style={{ marginTop: 24 }}>Template text for demonstration. Each business using {brand.name} should review it with its legal advisor.</p>
        </article>
      </div>
    </main>
  );
}
