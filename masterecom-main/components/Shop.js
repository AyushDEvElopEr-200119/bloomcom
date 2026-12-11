"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "./Store";
import { live } from "@/lib/data/live";
import { testimonials } from "@/lib/data/seed";
import Reveal from "./Reveal";
import { useCart } from "./Cart";
import ProductCard from "./ProductCard";
import Icon from "./Icon";
import Link from "next/link";
import { categories, products, inr } from "@/lib/products";
const Eyebrow = ({ children }) => <span className="eyebrow"><i className="odot" />{children}</span>;

/* Draggable 3D ring of categories; clicking one also remembers it as the shopper's favourite. */
export function Categories() {
  const { setFavCat } = useStore();
  const [ang, setAng] = useState(0);
  const drag = useRef(null), moved = useRef(false), hover = useRef(false);
  const n = categories.length, step = 360 / n;
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("embed")) return;
    let raf; const spin = () => { if (!drag.current && !hover.current) setAng(a => a - 0.06); raf = requestAnimationFrame(spin); };
    raf = requestAnimationFrame(spin); return () => cancelAnimationFrame(raf);
  }, []);
  const down = e => { drag.current = { x: e.clientX, a: ang }; moved.current = false; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = e => { if (!drag.current) return; const dx = e.clientX - drag.current.x; if (Math.abs(dx) > 4) moved.current = true; setAng(drag.current.a + dx * 0.35); };
  const up = () => { if (!drag.current) return; drag.current = null; setAng(a => Math.round(a / step) * step); };
  const front = ((Math.round(-ang / step) % n) + n) % n;
  return (
    <section className="wrap shop-sec cat-sec" id="categories">
      <Reveal><Eyebrow>SHOP BY CATEGORY</Eyebrow></Reveal>
      <Reveal as="h2" className="mega sm" delay={100}>Everything you love, in one place</Reveal>
      <div className="ring-wrap" data-cursor="Drag" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onMouseEnter={() => (hover.current = true)} onMouseLeave={() => { hover.current = false; up(); }}>
        <div className="ring3d" style={{ transform: `translateZ(calc(var(--r) * -1)) rotateY(${ang}deg)` }}>
          {categories.map((c, i) => (
            <Link key={c.name} href={`/shop?cat=${encodeURIComponent(c.name)}`} draggable={false}
              className={`ring-card ${i === front ? "front" : ""}`} style={{ transform: `rotateY(${i * step}deg) translateZ(var(--r)) rotateY(${-(i * step) - ang}deg)`, opacity: .35 + .65 * Math.max(0, Math.cos(((i * step + ang) * Math.PI) / 180)) }}
              onClick={e => { if (moved.current) { e.preventDefault(); return; } setFavCat(c.name); }}>
              <img src={c.img} alt="" draggable={false} /><span>{c.name}<Icon name="arrow" size={14} /></span>
            </Link>
          ))}
        </div>
      </div>
      <div className="ring-ctrl">
        <button className="icon-btn" onClick={() => setAng(a => Math.round(a / step) * step + step)} aria-label="Previous category">←</button>
        <span className="muted small">Drag to explore · <b>{categories[front].name}</b></span>
        <button className="icon-btn" onClick={() => setAng(a => Math.round(a / step) * step - step)} aria-label="Next category">→</button>
      </div>
    </section>
  );
}

export function ProductGrid() {
  const { favCat } = useStore();
  const [filter, setFilter] = useState("All");
  const tabs = ["All", ...new Set(products.map(p => p.cat))];
  const list = useMemo(() => {
    if (filter !== "All") return products.filter(p => p.cat === filter).slice(0, 8);
    // lead with the shopper's favourite category when we know it
    return [...products].sort((a, b) => (b.cat === favCat) - (a.cat === favCat)).slice(0, 8);
  }, [filter, favCat]);
  return (
    <section id="products" className="wrap shop-sec">
      <div className="shop-head">
        <div><Reveal><Eyebrow>{favCat ? `BECAUSE YOU LIKE ${favCat.toUpperCase()}` : "TRENDING NOW"}</Eyebrow></Reveal><Reveal as="h2" className="mega sm" delay={100}>Featured products</Reveal></div>
        <div className="tabs">{tabs.map(t => <button key={t} className={t === filter ? "on" : ""} onClick={() => setFilter(t)}>{t}</button>)}</div>
      </div>
      <div className="p-grid">
        {list.map((p, k) => (
          <Reveal key={p.id} delay={(k % 4) * 90}><ProductCard p={p} /></Reveal>
        ))}
      </div>
    </section>
  );
}

export function DealBanner() {
  const [left, setLeft] = useState(null);
  useEffect(() => {
    const end = new Date(); end.setHours(23, 59, 59, 999);
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t);
  }, []);
  const parts = left == null ? ["--", "--", "--"] : [3600000, 60000, 1000].map((d, i) => String(Math.floor(left / d) % (i ? 60 : 24)).padStart(2, "0"));
  return (
    <section className="wrap shop-sec">
      <Reveal className="deal">
        <div className="deal-text">
          <Eyebrow>DEAL OF THE DAY</Eyebrow>
          <h2 className="mega sm">Up to 40% off with your card</h2>
          <p className="lead">Extra 10% instant discount and no-cost EMI on electronics. Today only.</p>
          <div className="countdown">{["Hours", "Mins", "Secs"].map((l, i) => <div key={l}><b>{parts[i]}</b><span>{l}</span></div>)}</div>
          <a href="#products" className="btn">Shop the deal</a>
        </div>
        <div className="deal-img"><img src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900&q=80&auto=format&fit=crop" alt="" /></div>
      </Reveal>
    </section>
  );
}

export function Perks() {
  const perks = [["truck", "Free delivery", "On orders above ₹499"], ["lock", "Secure payments", "Tokenised card checkout"], ["return", "Easy returns", "30-day return window"], ["card", "No-cost EMI", "On cards, 3–12 months"]];
  return (
    <section className="wrap perks">
      {perks.map(([i, t, d], k) => <Reveal key={t} delay={k * 80} className="perk"><span className="perk-ic"><Icon name={i} size={20} /></span><div><b>{t}</b><p className="muted small">{d}</p></div></Reveal>)}
    </section>
  );
}

export function Reviews() {
  const r = live.on && testimonials.length >= 3 ? testimonials : [ // live: approved 4–5 star reviews from Supervision
    ["Aarav S.", "Mumbai", "Checkout took seconds with tap-to-pay. Delivery was a day early!"],
    ["Priya M.", "Pune", "Got the cashback straight on my card. The EMI option made a big purchase easy."],
    ["Rohan K.", "Delhi", "Great selection and the returns process was painless."],
    ["Ananya R.", "Bengaluru", "Redeemed my Bloom points for a dinner voucher. Honestly unforgettable."],
    ["Vikram T.", "Chennai", "The flash sale is dangerous. Bought headphones and a speaker in two taps."],
    ["Meera J.", "Jaipur", "Love that my card number is never shared with the shop. Feels safe."],
    ["Kabir D.", "Hyderabad", "Wishlist alerts told me when my sneakers dropped in price. Grabbed them."],
    ["Sara F.", "Kolkata", "Smooth app, fast delivery, and the gift wrapping was lovely."],
  ];
  const card = ([n, c, t], k) => (
    <figure key={k} className="review wall-card">
      <div className="stars">{[1, 2, 3, 4, 5].map(s => <Icon key={s} name="star" size={14} fill="currentColor" />)}</div>
      <blockquote>“{t}”</blockquote>
      <figcaption><span className="avatar sm">{n[0]}</span><b>{n}</b><span className="muted small">{c}</span></figcaption>
    </figure>
  );
  const col = (list, rev) => <div className={`wall-col ${rev ? "rev" : ""}`}><div>{[...list, ...list].map(card)}</div></div>;
  return (
    <section className="wrap shop-sec wall-sec">
      <div>
        <Reveal><Eyebrow>CUSTOMER STORIES</Eyebrow></Reveal>
        <Reveal as="h2" className="mega sm" delay={100}>Loved by shoppers across India</Reveal>
        <Reveal delay={200}><p className="lead">4.8 average from 12,400+ verified reviews.</p></Reveal>
      </div>
      <div className="wall" aria-label="Customer reviews">{col(r.slice(0, 4))}{col(r.slice(4), true)}</div>
    </section>
  );
}

export function Newsletter() {
  const [done, setDone] = useState(false);
  return (
    <section className="wrap shop-sec">
      <Reveal className="news">
        <h2 className="mega sm">Get ₹250 off your first order</h2>
        {done ? <p className="lead">Thanks! Check your inbox for your code.</p> :
          <form onSubmit={e => { e.preventDefault(); setDone(true); }} className="news-form">
            <input type="email" required placeholder="Your email address" /><button className="btn">Subscribe</button>
          </form>}
      </Reveal>
    </section>
  );
}
