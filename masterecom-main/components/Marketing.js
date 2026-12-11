"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Reveal from "./Reveal";
import ProductCard from "./ProductCard";
import Icon from "./Icon";
import { useStore } from "./Store";
import { products, getProduct, inr, img } from "@/lib/products";
const Eyebrow = ({ children }) => <span className="eyebrow"><i className="odot" />{children}</span>;

/* Instagram-style story circles with a full-screen story viewer */
export function Stories() {
  const items = products.slice(0, 8);
  const [seen, setSeen] = useState([]);
  const [open, setOpen] = useState(-1);
  useEffect(() => { if (open < 0) return; setSeen(s => [...new Set([...s, open])]); const t = setTimeout(() => setOpen(o => o + 1 < items.length ? o + 1 : -1), 4000); return () => clearTimeout(t); }, [open, items.length]);
  const p = items[open];
  return (
    <section className="wrap stories-sec">
      <div className="stories swipe">{items.map((x, i) => (
        <button key={x.id} className={`story-c ${seen.includes(i) ? "seen" : ""}`} onClick={() => setOpen(i)}>
          <span className="ring-g"><img src={x.img} alt="" /></span><small>{x.badge || x.cat}</small></button>))}
      </div>
      {p && <div className="story-view" onClick={() => setOpen(-1)}>
        <div className="sv-card" onClick={e => e.stopPropagation()}>
          <div className="sv-bars">{items.map((_, i) => <i key={`${i}-${open}`} className={i < open ? "done" : i === open ? "run" : ""} />)}</div>
          <img src={p.gallery[0]} alt="" />
          <button className="sv-nav l" onClick={() => setOpen(Math.max(0, open - 1))} aria-label="Previous" />
          <button className="sv-nav r" onClick={() => setOpen(open + 1 < items.length ? open + 1 : -1)} aria-label="Next" />
          <div className="sv-info"><span className="chip">New arrival</span><h3>{p.name}</h3><Link href={`/product/${p.id}`} className="btn" onClick={() => setOpen(-1)}>Shop now · {inr(p.price)}</Link></div>
        </div>
      </div>}
    </section>
  );
}

/* Festive sale banner with floating diyas, sparkles and lanterns */
export function FestiveBanner() {
  const sparks = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ l: (i * 37) % 100, d: (i * 0.53) % 4, s: 4 + (i % 5) * 2 })), []);
  return (
    <section className="wrap shop-sec" id="deals">
      <Reveal className="festive">
        <div className="sparks">{sparks.map((s, i) => <i key={i} style={{ left: `${s.l}%`, animationDelay: `${s.d}s`, width: s.s, height: s.s }} />)}</div>
        <div className="lanterns">{[0, 1, 2].map(i => <span key={i} className="lantern" style={{ animationDelay: `${i * .6}s` }} />)}</div>
        <div className="fest-text">
          <span className="eyebrow light"><i className="odot" />FESTIVE SALE · LIVE NOW</span>
          <h2 className="mega">Diwali Dhamaka</h2>
          <p className="lead">Up to 60% off + extra 10% instant discount on card payments.</p>
          <Link href="/shop" className="btn">Shop the sale <Icon name="arrow" size={16} /></Link>
        </div>
        <div className="diyas">{[0, 1, 2, 3, 4].map(i => <div key={i} className="diya" style={{ animationDelay: `${i * .3}s` }}><span className="flame" /></div>)}</div>
      </Reveal>
    </section>
  );
}

/* Shop the look: a photo with pulsing hotspots */
export function ShopTheLook() {
  const spots = [{ id: 7, x: 47, y: 18 }, { id: 11, x: 40, y: 45 }, { id: 6, x: 72, y: 50 }, { id: 3, x: 52, y: 88 }];
  const [active, setActive] = useState(0);
  const { add } = useStore();
  const p = getProduct(spots[active].id);
  return (
    <section className="wrap shop-sec look">
      <Reveal className="look-img">
        <img src={img("photo-1515886657613-9f3515b0c78f", 1200)} alt="Model wearing an outfit" />
        {spots.map((s, i) => <button key={s.id} className={`spot ${i === active ? "on" : ""}`} style={{ left: `${s.x}%`, top: `${s.y}%` }} onClick={() => setActive(i)} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} aria-label={getProduct(s.id).name}><Icon name="plus" size={14} /></button>)}
      </Reveal>
      <div>
        <Eyebrow>SHOP THE LOOK</Eyebrow>
        <h2 className="mega sm">Weekend in the city</h2>
        <p className="lead">Hover or tap the dots to explore each piece of the outfit.</p>
        <div className="look-card" key={p.id}>
          <img src={p.img} alt="" /><div><span className="muted small">{p.cat}</span><h3>{p.name}</h3><b>{inr(p.price)}</b></div>
          <button className="btn btn-dark sm" onClick={e => add(p, { color: p.colors[0].name, size: p.sizes?.[0], filter: p.colors[0].f }, e.currentTarget.parentElement.querySelector("img"))}>Add</button>
        </div>
        <button className="btn btn-outline" onClick={() => spots.forEach(s => { const x = getProduct(s.id); add(x, { color: x.colors[0].name, size: x.sizes?.[0] }); })}>Add whole look · {inr(spots.reduce((a, s) => a + getProduct(s.id).price, 0))}</button>
      </div>
    </section>
  );
}

/* Horizontal carousel with drag/swipe and arrow buttons */
export function Carousel({ title, eyebrow, list }) {
  const track = useRef(null);
  const go = d => track.current.scrollBy({ left: d * track.current.clientWidth * .8, behavior: "smooth" });
  if (!list.length) return null;
  return (
    <section className="wrap shop-sec">
      <div className="shop-head"><div><Eyebrow>{eyebrow}</Eyebrow><h2 className="mega sm">{title}</h2></div>
        <div className="story-arrows static"><button onClick={() => go(-1)} aria-label="Previous"><Icon name="left" size={16} /></button><button onClick={() => go(1)} aria-label="Next"><Icon name="arrow" size={16} /></button></div></div>
      <div className="carousel swipe" ref={track}>{list.map(p => <div key={p.id} className="car-item"><ProductCard p={p} /></div>)}</div>
    </section>
  );
}
export function RecentlyViewed() {
  const { recent } = useStore();
  return <Carousel eyebrow="PICK UP WHERE YOU LEFT OFF" title="Recently viewed" list={recent.map(getProduct).filter(Boolean)} />;
}
export function TopPicks() {
  const { recent, wish } = useStore();
  const list = useMemo(() => {
    const cats = new Set([...recent, ...wish].map(id => getProduct(id)?.cat));
    return [...products].sort((a, b) => (cats.has(b.cat) - cats.has(a.cat)) || b.rating - a.rating);
  }, [recent, wish]);
  return <Carousel eyebrow="CURATED FOR YOU" title="Top picks for you" list={list} />;
}
