"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "./Store";
import ZoomImage from "./ZoomImage";
import Icon from "./Icon";
import { Carousel } from "./Marketing";
import { getProduct, products, inr, off } from "@/lib/products";
import { stockLabel } from "@/lib/services/catalog";
import { useDb } from "@/lib/services/account";
import { Pill } from "./ui";
export default function ProductDetail({ id }) {
  const p = getProduct(id);
  const { add, view, wish, toggleWish, compare, toggleCompare } = useStore();
  const myReviews = (useDb("reviews") || []).filter(r => r.pid === p.id);
  const [stockTxt, stockTone] = stockLabel(p);
  const [c, setC] = useState(0), [s, setS] = useState(0), [g, setG] = useState(0), [tab, setTab] = useState("Details");
  const [pin, setPin] = useState(""), [eta, setEta] = useState("");
  const [showBar, setShowBar] = useState(false);
  const imgRef = useRef(null), btnRef = useRef(null), slider = useRef(null);
  useEffect(() => { view(p.id); }, [p.id]); // eslint-disable-line
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(btnRef.current); return () => io.disconnect();
  }, []);
  const color = p.colors[c];
  const doAdd = () => add(p, { color: color.name, size: p.sizes?.[s], filter: color.f }, imgRef.current);
  const checkPin = e => { e.preventDefault(); if (!/^\d{6}$/.test(pin)) return setEta("Enter a valid 6-digit PIN code"); const d = new Date(Date.now() + (pin[0] < 5 ? 1 : 3) * 864e5); setEta(`Delivery by ${d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" })} · Free`); };
  const onSwipe = () => { const el = slider.current; setG(Math.round(el.scrollLeft / el.clientWidth)); };
  const related = products.filter(x => x.cat === p.cat && x.id !== p.id).concat(products.filter(x => x.cat !== p.cat)).slice(0, 8);
  const tabs = {
    Details: <ul className="ticks">{["Premium build quality", "1-year brand warranty", "Free delivery & 30-day returns", "No-cost EMI from " + inr(p.price / 6) + "/month"].map(x => <li key={x}>{x}</li>)}</ul>,
    Specs: <table className="table" style={{ background: "transparent" }}><tbody>{p.specs.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>,
    Reviews: <div className="mini-reviews">{myReviews.map(r => <div key={r.id}><div className="stars">{Array.from({ length: r.rating }, (_, i) => <Icon key={i} name="star" size={14} fill="currentColor" />)}</div><p><b>{r.title}</b> {r.text}</p><b className="small">You · Verified buyer</b></div>)}{[["Ananya", 5, "Exactly as pictured, superb quality."], ["Vikram", 4, "Great value. Delivery was quick."], ["Meera", 5, "Bought a second one as a gift!"]].map(([n, r, t]) => <div key={n}><div className="stars">{Array.from({ length: r }, (_, i) => <Icon key={i} name="star" size={14} fill="currentColor" />)}</div><p>{t}</p><b className="small">{n} · Verified buyer</b></div>)}</div>,
    Delivery: <div><form className="pin" onSubmit={checkPin}><Icon name="pin" /><input value={pin} onChange={e => setPin(e.target.value)} placeholder="Enter PIN code" inputMode="numeric" maxLength={6} /><button className="btn btn-dark sm">Check</button></form>{eta && <p className="eta">{eta}</p>}<p className="muted" style={{ marginTop: 16 }}>Express delivery in 24h for metro cities. Easy 30-day returns with free pickup.</p></div>,
  };
  return (
    <main className="pdp-page">
      <div className="wrap crumbs"><Link href="/">Home</Link> / <Link href={`/category/${p.catSlug}`}>{p.cat}</Link> / <Link href={`/category/${p.catSlug}/${p.subSlug}`}>{p.sub}</Link> / <span>{p.name}</span></div>
      <div className="wrap pdp">
        <div className="pdp-gallery">
          <div className="pdp-thumbs">{p.gallery.map((x, i) => <button key={i} className={i === g ? "on" : ""} onClick={() => { setG(i); slider.current.scrollTo({ left: i * slider.current.clientWidth, behavior: "smooth" }); }}><img src={x} alt="" style={{ filter: color.f }} /></button>)}</div>
          <div className="pdp-main swipe" ref={slider} onScroll={onSwipe}>
            {p.gallery.map((x, i) => <ZoomImage key={i} ref={i === g ? imgRef : undefined} src={x} alt={p.name} style={{ filter: color.f }} className="pdp-slide" />)}
          </div>
          <div className="pdp-dots">{p.gallery.map((_, i) => <i key={i} className={i === g ? "on" : ""} />)}</div>
        </div>
        <div className="pdp-info">
          {p.badge && <span className="p-badge static">{p.badge}</span>}
          <span className="muted"><Link href={`/brands/${p.brandSlug}`} className="link-btn">{p.brand}</Link> · {p.cat}</span>
          <h1 className="pdp-title">{p.name}</h1>
          <div className="rating"><span className="stars">{[1, 2, 3, 4, 5].map(n => <Icon key={n} name="star" size={16} fill={n <= Math.round(p.rating) ? "currentColor" : "none"} />)}</span> {p.rating} · {p.reviews} reviews</div>
          <div className="price-lg"><b>{inr(p.price)}</b> <s className="muted">{inr(p.mrp)}</s> <span className="off">{off(p)}% off</span></div>
          <p className="muted small">Inclusive of all taxes · Earn {Math.floor(p.price / 20)} Bloom points</p>
          <div><Pill tone={stockTone}>{stockTxt}</Pill></div>
          <div className="opt"><span>Colour: <b>{color.name}</b></span><div className="color-dots">{p.colors.map((x, i) => <button key={x.name} className={i === c ? "on" : ""} style={{ background: x.hex }} onClick={() => setC(i)} aria-label={x.name} />)}</div></div>
          {p.sizes && <div className="opt"><span>Size</span><div className="sizes">{p.sizes.map((x, i) => <button key={x} className={i === s ? "on" : ""} onClick={() => setS(i)}>{x}</button>)}</div></div>}
          <div className="pdp-actions" ref={btnRef}>
            <button className="btn btn-dark big" onClick={doAdd} disabled={p.stock === 0}><Icon name="bag" /> {p.stock === 0 ? "Out of stock" : "Add to bag"}</button>
            <button className={`icon-btn lg heart-btn ${wish.includes(p.id) ? "on" : ""}`} onClick={() => toggleWish(p.id)} aria-label="Wishlist"><Icon name="heart" size={20} fill={wish.includes(p.id) ? "currentColor" : "none"} /></button>
          </div>
          <label className="cmp-toggle"><input type="checkbox" checked={compare.includes(p.id)} onChange={() => toggleCompare(p.id)} />Add to compare</label>
          <div className="pdp-perks">{[["truck", "Free delivery"], ["return", "30-day returns"], ["lock", "Secure payment"]].map(([i, t]) => <span key={t}><Icon name={i} /> {t}</span>)}</div>
          <div className="tabs-u">{Object.keys(tabs).map(t => <button key={t} className={t === tab ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>
          <div className="tab-body" key={tab}><p style={{ marginBottom: 16 }}>{tab === "Details" && p.desc}</p>{tabs[tab]}</div>
        </div>
      </div>
      <Carousel eyebrow="COMPLETE YOUR CART" title="You may also like" list={related} />
      <div className={`sticky-buy ${showBar ? "show" : ""}`}>
        <img src={p.img} alt="" style={{ filter: color.f }} /><div className="sb-txt"><b>{p.name}</b><span>{inr(p.price)} · {color.name}{p.sizes ? ` · ${p.sizes[s]}` : ""}</span></div>
        <button className="btn btn-dark" onClick={doAdd}>Add to bag</button>
      </div>
    </main>
  );
}
