"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useStore } from "./Store";
import Icon from "./Icon";
import { products, inr } from "@/lib/products";
const trending = ["Headphones", "Sneakers", "Watch", "Backpack", "Gift"];
export default function SearchOverlay() {
  const { search, setSearch } = useStore();
  const [q, setQ] = useState("");
  const input = useRef(null);
  const router = useRouter();
  useEffect(() => {
    if (search) setTimeout(() => input.current?.focus(), 250);
    const k = e => { if (e.key === "Escape") setSearch(false); if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); setSearch(true); } };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [search, setSearch]);
  const res = q ? products.filter(p => (p.name + p.cat + p.brand + p.sub).toLowerCase().includes(q.toLowerCase())) : products.slice(0, 4);
  const shown = res.slice(0, 8);
  const close = () => { setSearch(false); setQ(""); };
  return (
    <div className={`search-ov ${search ? "show" : ""}`} aria-hidden={!search}>
      <div className="search-inner wrap">
        <button className="icon-btn search-close" onClick={close} aria-label="Close search"><Icon name="close" /></button>
        <form className="search-field" role="search" onSubmit={e => { e.preventDefault(); if (!q.trim()) return; router.push(`/search?q=${encodeURIComponent(q.trim())}`); close(); }}><Icon name="search" size={28} /><input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Search products, brands, categories…" aria-label="Search" /></form>
        <div className="trend">{trending.map((t, i) => <button key={t} style={{ transitionDelay: `${150 + i * 50}ms` }} onClick={() => setQ(t)}>↗ {t}</button>)}</div>
        <p className="muted small" style={{ margin: "32px 0 16px" }}>{q ? <>{res.length} results{res.length > 8 && <> · <a href={`/search?q=${encodeURIComponent(q)}`} onClick={close} className="link-btn">See all</a></>} · press Enter for the full results page</> : "Suggested for you"}</p>
        <div className="search-res">{shown.map((p, i) => (
          <Link key={p.id} href={`/product/${p.id}`} onClick={close} className="sr" style={{ transitionDelay: `${200 + i * 60}ms` }}><img src={p.img} alt="" /><div><b>{p.name}</b><span className="muted small">{p.cat} · {inr(p.price)}</span></div></Link>))}
          {q && !res.length && <p>No matches for “{q}”.</p>}</div>
      </div>
    </div>
  );
}
