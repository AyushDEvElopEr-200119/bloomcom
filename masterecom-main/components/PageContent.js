/* Renders page text written in Supervision › Storefront › Pages.
   Simple format: "## Heading" lines, "- " list lines, blank lines between paragraphs.
   {store}, {email}, {phone} and {address} are replaced with the store's details. No HTML is executed. */
import { brand } from "@/lib/brand";

export const fillStore = t => String(t ?? "").replace(/\{store\}/g, brand.name).replace(/\{email\}/g, brand.email).replace(/\{phone\}/g, brand.phone).replace(/\{address\}/g, brand.address);

/* drops a leading "Last updated ..." paragraph (shown in the page header instead) */
export const bodyOf = t => String(t ?? "").replace(/^\s*Last updated[^\n]*\n+/i, "");
export const updatedOf = (t, fallback) => String(t ?? "").match(/^\s*Last updated ([^\n]+)/i)?.[1] || fallback;

export default function PageContent({ text }) {
  const blocks = fillStore(bodyOf(text)).split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  return blocks.map((b, i) => {
    if (b.startsWith("## ")) return <h2 key={i}>{b.slice(3)}</h2>;
    const lines = b.split("\n");
    if (lines.every(l => l.trim().startsWith("- "))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{l.trim().slice(2)}</li>)}</ul>;
    return <p key={i}>{lines.map((l, j) => <span key={j}>{j > 0 && <br />}{l}</span>)}</p>;
  });
}
