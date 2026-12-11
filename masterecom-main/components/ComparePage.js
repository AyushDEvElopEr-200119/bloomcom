"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "./Store";
import Icon from "./Icon";
import { PageHead, Empty, Stars, Pill } from "./ui";
import { getProduct, inr, off, products } from "@/lib/products";
import { stockLabel } from "@/lib/services/catalog";

export default function ComparePage() {
  const { compare, toggleCompare, add, ready } = useStore();
  const [pick, setPick] = useState("");
  const list = compare.map(getProduct).filter(Boolean);
  const cheapest = Math.min(...list.map(p => p.price)), topRated = Math.max(...list.map(p => p.rating));
  const rows = [
    ["Price", p => <span className={p.price === cheapest && list.length > 1 ? "best" : ""}>{inr(p.price)} <s className="muted small">{inr(p.mrp)}</s></span>],
    ["Discount", p => `${off(p)}% off`],
    ["Rating", p => <span className={p.rating === topRated && list.length > 1 ? "best" : ""}><Stars value={p.rating} /> {p.rating} ({p.reviews})</span>],
    ["Brand", p => <Link href={`/brands/${p.brandSlug}`} className="link-btn">{p.brand}</Link>],
    ["Category", p => `${p.cat} › ${p.sub}`],
    ["Colours", p => p.colors.map(c => c.name).join(", ")],
    ["Sizes", p => p.sizes?.join(", ") || "One size"],
    ["Availability", p => { const [t, tone] = stockLabel(p); return <Pill tone={tone}>{t}</Pill>; }],
    ["Warranty", p => p.specs.find(s => s[0] === "Warranty")[1]],
  ];
  const addable = products.filter(p => !compare.includes(p.id) && (!list.length || p.cat === list[0].cat));
  return (
    <main className="wrap page">
      <PageHead eyebrow="COMPARE" title="Compare products" sub="Up to 4 products side by side. Best values are highlighted." crumbs={[["Home", "/"], ["Shop", "/shop"], ["Compare"]]}
        actions={list.length < 4 && ready && <select className="sel" value={pick} onChange={e => { if (e.target.value) toggleCompare(+e.target.value); setPick(""); }} aria-label="Add a product to compare">
          <option value="">+ Add a product</option>{addable.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>} />
      {ready && !list.length ? <Empty title="Nothing to compare yet" body="Tick “Compare” on any product card to add it here." action={<Link href="/shop" className="btn btn-dark">Browse products</Link>} />
        : <div className="cmp" style={{ "--n": list.length }}>
          <div className="cmp-row"><div>Product</div>{list.map(p => <div key={p.id}>
            <Link href={`/product/${p.id}`}><img src={p.img} alt={p.name} /></Link><b>{p.name}</b>
            <div className="btn-row" style={{ marginTop: 10 }}><button className="btn btn-dark sm" disabled={!p.stock} onClick={() => add(p, { color: p.colors[0]?.name, size: p.sizes?.[0], filter: p.colors[0]?.f })}>Add to bag</button>
              <button className="btn btn-outline sm" onClick={() => toggleCompare(p.id)} aria-label={`Remove ${p.name}`}><Icon name="close" size={14} /></button></div></div>)}</div>
          {rows.map(([label, fn]) => <div className="cmp-row" key={label}><div>{label}</div>{list.map(p => <div key={p.id}>{fn(p)}</div>)}</div>)}
        </div>}
    </main>
  );
}
