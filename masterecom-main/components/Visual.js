"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Reveal from "./Reveal";
import Icon from "./Icon";
import { useStore } from "./Store";
import { getProduct, inr, off, img } from "@/lib/products";

const Eyebrow = ({ children, light }) => <span className={`eyebrow ${light ? "light" : ""}`}><i className="odot" />{children}</span>;
const opts = p => ({ color: p.colors[0]?.name, size: p.sizes?.[0], filter: p.colors[0]?.f });

/* ───────── New this week: editorial image grid ───────── */
const FRESH = [
  { img: "photo-1483985988355-763728e1935b", title: "The festive edit", sub: "Outfits, gifts and lights", href: "/shop?sort=new", big: true },
  { img: "photo-1505740420928-5e560c06d30e", title: "Sound on", sub: "Headphones from ₹2,999", href: "/shop?cat=Electronics" },
  { img: "photo-1445205170230-053b83016050", title: "Linen season", sub: "Light layers", href: "/shop?cat=Fashion" },
  { img: "photo-1484101403633-562f891dc89a", title: "Cosy corners", sub: "Home under ₹3k", href: "/shop?cat=Home%20%26%20Living" },
  { img: "photo-1488646953014-85cb44e25828", title: "Pack light", sub: "Travel picks", href: "/shop?cat=Travel" },
];
export function NewThisWeek() {
  return (
    <section className="wrap shop-sec fresh">
      <div className="shop-head">
        <div><Reveal><Eyebrow>NEW THIS WEEK</Eyebrow></Reveal><Reveal as="h2" className="mega sm" delay={100}>Fresh in, just for you</Reveal></div>
        <Link href="/shop?sort=new" className="btn btn-outline">See all new <Icon name="arrow" size={16} /></Link>
      </div>
      <div className="fresh-grid">
        {FRESH.map((f, i) => (
          <Reveal key={f.img} delay={i * 70} className={`fresh-tile ${f.big ? "big" : ""}`}>
            <Link href={f.href}>
              <img src={img(f.img, f.big ? 1100 : 600)} alt="" />
              <div className="fresh-cap"><b>{f.title}</b><span>{f.sub}</span></div>
              <i className="fresh-go"><Icon name="arrow" size={16} /></i>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ───────── Festive deals: banner + live deal tiles in one block ───────── */
export function FestiveDeals() {
  const { add } = useStore();
  const sparks = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ l: (i * 37) % 100, d: (i * 0.53) % 4, s: 4 + (i % 5) * 2 })), []);
  const [now, setNow] = useState(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const end = new Date(now ?? 0); end.setHours(23, 59, 59, 999);
  const left = now == null ? null : end - now;
  const hms = left == null ? "--:--:--" : [36e5, 6e4, 1e3].map((d, i) => String(Math.floor(left / d) % (i ? 60 : 24)).padStart(2, "0")).join(":");
  const deals = [8, 4, 3, 10].map(getProduct).filter(Boolean);
  return (
    <section className="wrap shop-sec" id="deals">
      <Reveal className="fest2">
        <div className="sparks">{sparks.map((s, i) => <i key={i} style={{ left: `${s.l}%`, animationDelay: `${s.d}s`, width: s.s, height: s.s }} />)}</div>
        <div className="fest2-top">
          <div>
            <Eyebrow light>FESTIVE SALE · LIVE NOW</Eyebrow>
            <h2 className="fest2-title">Diwali <em>Dhamaka</em></h2>
            <p className="fest2-lead">Up to 60% off + extra 10% instant discount on card payments.</p>
            <div className="fest2-row">
              <Link href="/shop" className="btn fest2-btn">Shop the sale <Icon name="arrow" size={16} /></Link>
              <span className="fest2-timer">Ends in <b>{hms}</b></span>
            </div>
          </div>
          <div className="fest2-photo">
            <img src={img("photo-1513885535751-8b9238bd345a", 900)} alt="Wrapped festive gifts" />
            <span className="fest2-stamp">Extra<br /><b>10%</b><br />on card</span>
          </div>
        </div>
        <div className="fest2-deals">
          {deals.map(p => (
            <div key={p.id} className="fest2-deal">
              <Link href={`/product/${p.id}`} className="fest2-img"><img src={p.img} alt="" /><span>-{off(p)}%</span></Link>
              <div className="fest2-info"><b>{p.name}</b><span>{inr(p.price)} <s>{inr(p.mrp)}</s></span></div>
              <button aria-label={`Add ${p.name} to bag`} onClick={e => add(p, opts(p), e.currentTarget.parentElement.querySelector("img"))}><Icon name="plus" size={14} /></button>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

/* ───────── Shop the look: three looks, switchable, with hotspots ───────── */
const LOOKS = [
  { name: "Weekend in the city", img: "photo-1515886657613-9f3515b0c78f", spots: [{ id: 7, x: 47, y: 18 }, { id: 11, x: 40, y: 45 }, { id: 6, x: 72, y: 50 }, { id: 3, x: 52, y: 88 }] },
  { name: "Golden hour", img: "photo-1509631179647-0177331693ae", spots: [{ id: 7, x: 50, y: 22 }, { id: 2, x: 34, y: 55 }, { id: 3, x: 56, y: 90 }] },
  { name: "Smart casual", img: "photo-1507003211169-0a1dd7228f2d", spots: [{ id: 11, x: 50, y: 78 }, { id: 2, x: 24, y: 88 }, { id: 6, x: 78, y: 70 }] },
];
export function LookBook() {
  const [look, setLook] = useState(0);
  const [active, setActive] = useState(0);
  const { add } = useStore();
  const L = LOOKS[look];
  const items = L.spots.map(s => getProduct(s.id));
  const total = items.reduce((a, x) => a + x.price, 0);
  return (
    <section className="wrap shop-sec lookbook">
      <div className="shop-head">
        <div><Reveal><Eyebrow>SHOP THE LOOK</Eyebrow></Reveal><Reveal as="h2" className="mega sm" delay={100}>Wear it how they do</Reveal></div>
        <div className="lb-tabs">{LOOKS.map((l, i) => (
          <button key={l.name} className={i === look ? "on" : ""} onClick={() => { setLook(i); setActive(0); }}><img src={img(l.img, 120)} alt="" />{l.name}</button>
        ))}</div>
      </div>
      <div className="lb-body">
        <div className="lb-photo" key={L.img}>
          <img src={img(L.img, 1200)} alt={`Outfit: ${L.name}`} />
          {L.spots.map((s, i) => (
            <button key={s.id} className={`spot ${i === active ? "on" : ""}`} style={{ left: `${s.x}%`, top: `${s.y}%` }}
              onClick={() => setActive(i)} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} aria-label={items[i].name}><Icon name="plus" size={12} /></button>
          ))}
          <span className="lb-count">{look + 1} / {LOOKS.length}</span>
        </div>
        <div className="lb-side">
          <h3 className="lb-name">{L.name}</h3>
          <p className="muted">Hover or tap the dots, or pick a piece below.</p>
          <ul className="lb-list">
            {items.map((x, i) => (
              <li key={x.id} className={i === active ? "on" : ""} onMouseEnter={() => setActive(i)}>
                <Link href={`/product/${x.id}`}><img src={x.img} alt="" /></Link>
                <div><span className="muted small">{x.cat}</span><b>{x.name}</b><span>{inr(x.price)}</span></div>
                <button className="icon-btn" aria-label={`Add ${x.name} to bag`} onClick={e => add(x, opts(x), e.currentTarget.parentElement.querySelector("img"))}><Icon name="plus" size={14} /></button>
              </li>
            ))}
          </ul>
          <button className="btn btn-dark full" onClick={() => items.forEach(x => add(x, opts(x)))}>Add whole look · {inr(total)}</button>
        </div>
      </div>
    </section>
  );
}
