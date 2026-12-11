import Link from "next/link";
import { brand } from "@/lib/brand";
import { categories } from "@/lib/products";
import { site } from "@/lib/data/live";
/* Built-in columns; Supervision › Storefront › Navigation (footer) replaces them: each top-level link with sub-links is a column. */
const DEFAULT_COLS = {
  "NEED HELP?": [["Contact us", "/contact"], ["FAQ", "/faq"], ["Track order", "/account/orders"], ["Support tickets", "/account/support"], ["Shipping", "/policies/shipping"]],
  "COMPANY": [["About us", "/about"], ["Brands", "/brands"], ["Bloom points", "/account/points"], ["Careers", "/about#careers"]],
  "POLICIES": [["Privacy policy", "/policies/privacy"], ["Terms & conditions", "/policies/terms"], ["Returns & refunds", "/policies/returns"], ["Cancellation", "/policies/cancellation"], ["Cookie policy", "/policies/cookies"]],
};
export default function Footer() {
  const fromNav = site.nav?.footer?.filter(c => c.children?.length);
  const cols = { ...(fromNav?.length ? Object.fromEntries(fromNav.map(c => [c.label, c.children.map(x => [x.label, x.href])])) : DEFAULT_COLS), SHOP: categories.map(c => [c.name, `/category/${c.slug}`]) };
  return (
    <footer className="footer"><div className="container">
      <p className="f-country">India (IN)</p>
      <h2 className="f-title">We are always here when<br />you need us.</h2>
      <div className="footer-grid">
        {Object.entries(cols).map(([h, items]) => (
          <div key={h}><h4>{h}</h4><ul>{items.map(([x, href]) => <li key={x}><Link href={href}>{x}</Link></li>)}</ul></div>
        ))}
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} {brand.name} · Powered by {String(brand.company).replace(/\.$/, "")}. &nbsp;&nbsp; <Link href="/policies/privacy">Privacy</Link> · <Link href="/policies/terms">Terms</Link> · <Link href="/policies/cookies">Manage cookies</Link></span>
        <select className="country-select" defaultValue="in" aria-label="Region"><option value="in">India (English)</option></select>
        <span className="socials">{brand.socials.map(([n, h]) => <a key={n} href={h} target="_blank" rel="noreferrer" aria-label={n}>{n === "Instagram" ? "ig" : n === "Facebook" ? "f" : n === "X" ? "𝕏" : "▶"}</a>)}</span>
      </div>
    </div></footer>
  );
}
