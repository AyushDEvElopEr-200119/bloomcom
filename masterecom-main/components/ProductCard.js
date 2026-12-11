"use client";
import Link from "next/link";
import { useRef } from "react";
import { useStore } from "./Store";
import Icon from "./Icon";
import { inr, off } from "@/lib/products";
export default function ProductCard({ p, list = false }) {
  const { add, wish, toggleWish, setQuick, compare, toggleCompare } = useStore();
  const cmp = compare?.includes(p.id);
  const imgRef = useRef(null);
  const liked = wish.includes(p.id);
  return (
    <div className={`p-card ${list ? "as-list" : ""}`} data-cursor="View"
      onMouseMove={list ? undefined : e => { const el = e.currentTarget, r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.setProperty("--rx", `${(.5 - y) * 8}deg`); el.style.setProperty("--ry", `${(x - .5) * 10}deg`); el.style.setProperty("--gx", `${x * 100}%`); el.style.setProperty("--gy", `${y * 100}%`); }}
      onMouseLeave={list ? undefined : e => { const el = e.currentTarget; ["--rx", "--ry"].forEach(v => el.style.setProperty(v, "0deg")); }}>
      <div className="p-media"><span className="p-glare" aria-hidden />
        <Link href={`/product/${p.id}`}><img ref={imgRef} src={p.img} alt={p.name} loading="lazy" /></Link>
        {p.badge && <span className="p-badge">{p.badge}</span>}
        <button className={`heart ${liked ? "on" : ""}`} aria-label="Wishlist" onClick={() => toggleWish(p.id)}><Icon name="heart" size={18} fill={liked ? "currentColor" : "none"} /></button>
        <button className="quick-view" onClick={() => setQuick(p)} aria-label="Quick view"><Icon name="eye" size={16} /> Quick view</button>
        <button className="quick-add" onClick={() => add(p, { color: p.colors[0]?.name, size: p.sizes?.[0], filter: p.colors[0]?.f }, imgRef.current)}>Add to bag <Icon name="plus" size={14} /></button>
      </div>
      <div className="p-info">
        <span className="muted small">{p.brand || p.cat} · {p.rating ? <><Icon name="star" size={12} fill="currentColor" /> {p.rating}</> : "New"}</span>
        <Link href={`/product/${p.id}`}><h3>{p.name}</h3></Link>
        <div><b>{inr(p.price)}</b> <s className="muted">{inr(p.mrp)}</s> <span className="off">{off(p)}% off</span></div>
        {list && <p className="muted small" style={{ marginTop: 8 }}>{p.desc}</p>}
        <div className="row between" style={{ marginTop: 10 }}><div className="swatches" style={{ marginTop: 0 }}>{p.colors.map(c => <i key={c.name} style={{ background: c.hex }} title={c.name} />)}</div>
          <label className="cmp-toggle"><input type="checkbox" checked={!!cmp} onChange={() => toggleCompare(p.id)} />Compare</label></div>
        {p.stock === 0 && <span className="pill pill-bad" style={{ marginTop: 8 }}>Out of stock</span>}
      </div>
    </div>
  );
}
