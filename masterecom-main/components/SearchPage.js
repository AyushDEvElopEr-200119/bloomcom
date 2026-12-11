"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Listing from "./Listing";
import Icon from "./Icon";
import { categories } from "@/lib/services/catalog";
const SUGGEST = ["Headphones", "Sneakers", "Lamp", "Serum", "Backpack", "Yoga"];
export default function SearchPage() {
  const sp = useSearchParams(); const router = useRouter();
  const q = sp.get("q") || "";
  const [v, setV] = useState(q);
  useEffect(() => setV(q), [q]);
  const go = e => { e.preventDefault(); router.replace(`/search?q=${encodeURIComponent(v.trim())}`); };
  return (
    <Listing eyebrow="SEARCH" title={q ? `Results for “${q}”` : "Search"} q={q} crumbs={[["Home", "/"], ["Search"]]}
      empty={<div className="empty"><h2>No matches for “{q}”</h2><p className="muted">Check the spelling, or try one of these.</p>
        <div className="sub-chips" style={{ justifyContent: "center" }}>{SUGGEST.map(s => <Link key={s} href={`/search?q=${s}`}>{s}</Link>)}</div>
        <div className="sub-chips" style={{ justifyContent: "center" }}>{categories.map(c => <Link key={c.slug} href={`/category/${c.slug}`}>{c.name}</Link>)}</div></div>}>
      <form onSubmit={go} className="search-in" role="search" style={{ maxWidth: 560, marginBottom: 24 }}>
        <Icon name="search" size={18} /><input value={v} onChange={e => setV(e.target.value)} placeholder="Search products, brands, categories…" aria-label="Search" />
        {v && <button type="button" className="link-btn" onClick={() => { setV(""); router.replace("/search"); }}>Clear</button>}
      </form>
    </Listing>
  );
}
