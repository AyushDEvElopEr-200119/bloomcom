"use client";
import { useEffect, useRef, useState } from "react";
import Reveal from "./Reveal";
import Icon from "./Icon";
import { BloomMark } from "./Logo";
import { useCart } from "./Cart";
import Link from "next/link";
import { products, inr } from "@/lib/products";
import { live, site } from "@/lib/data/live";
const Eyebrow = ({ children }) => <span className="eyebrow"><i className="odot" />{children}</span>;
const inView = (ref, cb, threshold = 0.3) => {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { cb(); io.disconnect(); } }, { threshold });
  io.observe(ref.current); return () => io.disconnect();
};

/* Words slide up one by one */
export function SplitText({ text, className = "", as: Tag = "h2" }) {
  const ref = useRef(null); const [on, setOn] = useState(false);
  useEffect(() => inView(ref, () => setOn(true)), []);
  return <Tag ref={ref} className={`split ${on ? "in" : ""} ${className}`}>{text.split(" ").map((w, i) =>
    <span key={i} className="w"><span style={{ transitionDelay: `${i * 70}ms` }}>{w}</span></span>)}</Tag>;
}

/* 3D card that follows the mouse */
export function CardShowcase() {
  const ref = useRef(null);
  const [t, setT] = useState({ x: 0, y: 0, gx: 50, gy: 50 });
  const move = e => {
    const r = ref.current.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    setT({ x: (py - .5) * -24, y: (px - .5) * 24, gx: px * 100, gy: py * 100 });
  };
  return (
    <section className="wrap shop-sec showcase">
      <div>
        <Eyebrow>PAY SMARTER</Eyebrow>
        <SplitText className="mega sm" text="One tap. Endless checkout possibilities." />
        <Reveal delay={200}><ul className="ticks">
          <li>Tap to pay in under a second</li><li>5% back in Bloom points</li><li>Secure, certified payment gateways</li></ul></Reveal>
        <a href="#products" className="btn btn-dark magnetic">Apply now</a>
      </div>
      <div className="card-stage" ref={ref} onMouseMove={move} onMouseLeave={() => setT({ x: 0, y: 0, gx: 50, gy: 50 })}>
        <div className="blob" />
        <div className="pay-card" style={{ transform: `rotateX(${t.x}deg) rotateY(${t.y}deg)`, "--gx": `${t.gx}%`, "--gy": `${t.gy}%` }}>
          <div className="chip-gold" /><span className="contactless">)))</span>
          <div className="card-num">BLOOM PAY •••• 2026</div>
          <div className="card-foot"><span>PRIYA SHARMA<br /><small>VALID 12/30</small></span>
            <BloomMark size={40} /></div>
          <div className="shine" />
        </div>
      </div>
    </section>
  );
}

/* Count-up numbers */
function Counter({ to, suffix = "", dur = 1800 }) {
  const ref = useRef(null); const [v, setV] = useState(0);
  useEffect(() => inView(ref, () => {
    const s = performance.now();
    const f = now => { const p = Math.min(1, (now - s) / dur); setV(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }), [to, dur]);
  return <strong ref={ref}>{Number.isInteger(to) ? Math.round(v).toLocaleString("en-IN") : v.toFixed(1)}{suffix}</strong>;
}
export function Stats() {
  const s = [[2, "M+", "Happy shoppers"], [15000, "+", "Products listed"], [4.8, "★", "Average rating"], [24, "h", "Express delivery"]];
  return <section className="wrap stats-band">{s.map(([n, x, l], k) =>
    <Reveal key={l} delay={k * 100} className="stat-c"><Counter to={n} suffix={x} /><span>{l}</span></Reveal>)}</section>;
}

/* Pinned horizontal-scroll flash sale */
export function FlashSale({ title }) {
  const sec = useRef(null), track = useRef(null);
  const { add } = useCart();
  // connected: the live (or next) sale from Marketing › Flash sales; prices already include the sale discount
  const sale = live.on ? site.flashSales.find(f => f.live) || site.flashSales[0] : null;
  const list = sale ? sale.productIds.map(id => products.find(p => p.id === id)).filter(Boolean) : [...products].reverse();
  const soon = sale && !sale.live;
  const when = t => new Date(t).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  useEffect(() => {
    const on = () => {
      const s = sec.current, t = track.current; if (!s || !t) return;
      const r = s.getBoundingClientRect(); const max = t.scrollWidth - innerWidth + 40;
      const p = Math.min(1, Math.max(0, -r.top / (s.offsetHeight - innerHeight)));
      t.style.transform = `translateX(${-p * max}px)`;
      s.style.setProperty("--p", p);
    };
    on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, []);
  if (live.on && (!sale || !list.length)) return null; // no sale running or planned
  return (
    <section className="flash" ref={sec}>
      <div className="flash-sticky">
        <div className="wrap flash-head"><Eyebrow>{sale ? `FLASH SALE · ${sale.name.toUpperCase()}` : "FLASH SALE"}</Eyebrow><h2 className="mega sm">{title || "Scroll the steals ⚡"}</h2>
          {sale && <p className="lead" style={{ marginTop: 8 }} suppressHydrationWarning>{soon ? `${sale.discount}% off starts ${when(sale.startsAt)}` : `Ends ${when(sale.endsAt)}`}</p>}
          <div className="flash-bar"><i /></div></div>
        <div className="flash-track" ref={track}>
          {list.map((p, k) => (
            <div key={p.id} className="flash-card" style={{ "--r": `${k % 2 ? 3 : -3}deg` }}>
              <img src={p.img} alt="" />
              {sale ? (
                <div className="flash-info"><span className="flash-off">{soon ? `${sale.discount}% off soon` : `-${Math.round((1 - p.price / p.mrp) * 100)}%`}</span>
                  <h3>{p.name}</h3><b>{inr(p.price)}</b>
                  {soon ? <Link className="btn btn-outline sm" href={`/product/${p.id}`}>View</Link>
                    : <button className="btn btn-dark sm" onClick={() => add(p)}>Grab it</button>}</div>
              ) : (
                <div className="flash-info"><span className="flash-off">-{Math.round((1 - p.price / p.mrp) * 100 + 10)}%</span>
                  <h3>{p.name}</h3><b>{inr(Math.round(p.price * .9))}</b>
                  <button className="btn btn-dark sm" onClick={() => add({ ...p, price: Math.round(p.price * .9) })}>Grab it</button></div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* Brand logos marquee (two rows, opposite directions) */
export function Brands() {
  const b = ["NOVA", "Kairo", "LUMEN", "orbit", "Vela", "PEAK", "atlas", "Mira", "ZENTH", "Halo"];
  const row = r => <div className={`brand-row ${r ? "rev" : ""}`}><div>{[...b, ...b].map((x, i) => <span key={i}>{x}</span>)}</div></div>;
  return <section className="brands"><p className="center muted">Trusted by 500+ brands</p>{row(0)}{row(1)}</section>;
}

/* Steps with drawn line */
export function Steps() {
  const ref = useRef(null); const [on, setOn] = useState(false);
  useEffect(() => inView(ref, () => setOn(true)), []);
  const st = [["pick", "Pick", "Browse 15,000+ products"], ["card", "Tap", "Pay with one tap"], ["box", "Track", "Live order tracking"], ["party", "Enjoy", "Delivered in 24h"]];
  return (
    <section className="wrap shop-sec" ref={ref}>
      <Eyebrow>HOW IT WORKS</Eyebrow><SplitText className="mega sm" text="Checkout in four easy steps" />
      <div className={`steps ${on ? "in" : ""}`}>
        <svg className="steps-line" viewBox="0 0 1000 40" preserveAspectRatio="none"><path d="M0 20 Q 125 0 250 20 T 500 20 T 750 20 T 1000 20" /></svg>
        {st.map(([i, t, d], k) => <div key={t} className="step" style={{ transitionDelay: `${300 + k * 250}ms` }}>
          <div className="step-ic"><Icon name={i} size={32} /></div><b>{k + 1}. {t}</b><p className="muted small">{d}</p></div>)}
      </div>
    </section>
  );
}

/* FAQ accordion */
export function FAQ({ items, title = "Questions? We have answers.", more = true }) {
  const q = items || [["How fast is delivery?", "Most orders arrive within 24–48 hours in metro cities, and 3–5 days elsewhere."],
    ["Which payment methods can I use?", "Cards, UPI, net banking, wallets and cash on delivery."],
    ["What are Bloom points?", "You earn 5 points for every ₹100 you spend. Each point is ₹1 off a future order."],
    ["What is the return policy?", "Return any item within 30 days for a full refund to your original payment method."]];
  const [o, setO] = useState(0);
  return (
    <section className="wrap shop-sec faq">
      <div><Eyebrow>FAQ</Eyebrow><SplitText className="mega sm" text={title} />{more && <a href="/faq" className="btn btn-outline">All FAQs</a>}</div>
      <div>{q.map(([h, a], k) => (
        <div key={h} className={`faq-item ${o === k ? "open" : ""}`}>
          <button onClick={() => setO(o === k ? -1 : k)}>{h}<span className="plus" /></button>
          <div className="faq-a"><div><p>{a}</p></div></div>
        </div>))}</div>
    </section>
  );
}

/* App download with floating phone */
/* Pinned "get the app" section. The phone glides to the centre and plays the real
   mobile home page (the site itself, loaded at phone width) as you scroll, then
   hands back to the page. Inside that embedded copy a static phone is shown instead. */
const clamp01 = v => Math.min(1, Math.max(0, v));
function StaticPhone() {
  return (
    <div className="phone"><div className="notch" />
      {products.slice(0, 3).map(p => <div key={p.id} className="ph-row"><img src={p.img} alt="" /><div><b>{p.name}</b><span>{inr(p.price)}</span></div></div>)}
      <div className="ph-btn">Pay {inr(products[0].price + products[1].price + products[2].price)}</div></div>
  );
}
export function AppPromo() {
  const { notify } = useCart();
  const appNotify = store => notify(`Demo: the ${store} listing is added when the store app is published`);
  const sec = useRef(null), frame = useRef(null);
  const [p, setP] = useState(0);
  const [embed, setEmbed] = useState(true);
  const [load, setLoad] = useState(false);
  useEffect(() => { setEmbed(window.self !== window.top); }, []);
  useEffect(() => {
    if (embed) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setLoad(true); io.disconnect(); } }, { rootMargin: "150% 0px" });
    io.observe(sec.current);
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const s = sec.current; if (!s) return;
        const r = s.getBoundingClientRect();
        const prog = clamp01(-r.top / (s.offsetHeight - innerHeight));
        setP(prog);
        // drive the embedded page's scroll: from its top down to its own app section
        const w = frame.current?.contentWindow, d = w?.document;
        if (d?.body) {
          const stop = d.querySelector(".app-show");
          const max = stop ? stop.getBoundingClientRect().top + w.scrollY - 40 : d.documentElement.scrollHeight - w.innerHeight;
          w.scrollTo({ top: clamp01((prog - .16) / .7) * max, behavior: "instant" });
        }
      });
    };
    on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { io.disconnect(); cancelAnimationFrame(raf); removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [embed]);

  const a = clamp01(p / .16);               // phone glides in to the centre
  const c = clamp01((p - .88) / .12);       // and glides back out at the end
  const centre = a * (1 - c);
  const copy = 1 - centre;
  const scrolled = clamp01((p - .16) / .7);
  return (
    <section className={`app-show ${embed ? "is-embed" : ""}`} ref={sec}>
      <div className="as-sticky">
        <div className="wrap as-stage">
          <div className="as-copy" style={{ opacity: copy, transform: `translateX(${-centre * 60}px)`, pointerEvents: copy < .5 ? "none" : "auto" }}>
            <Eyebrow>GET THE APP</Eyebrow>
            <h2 className="mega sm">Shop on the go</h2>
            <p className="lead">App-only deals, instant price-drop alerts and one-tap reorders.</p>
            <div className="as-stores"><button className="btn btn-dark" onClick={() => appNotify("App Store")}> App Store</button><button className="btn btn-outline" onClick={() => appNotify("Google Play")}>▶ Google Play</button></div>
          </div>
          <div className="as-phone-pos" style={{ "--c": centre }}>
            <div className="orbit o1" /><div className="orbit o2" />
            <div className="as-phone">
              <div className="notch" />
              <div className="as-screen">
                {embed ? <StaticPhone /> : load
                  ? <iframe ref={frame} src="/" onLoad={() => setTimeout(() => window.dispatchEvent(new Event("scroll")), 300)} title="Mobile preview of the shop" tabIndex={-1} aria-hidden scrolling="no" />
                  : <div className="as-loading" />}
              </div>
            </div>
            <div className="float-chip c1"><Icon name="check" size={14} /> Paid</div>
            <div className="float-chip c2"><Icon name="truck" size={14} /> Out for delivery</div>
          </div>
          <div className="as-caption" style={{ opacity: centre }}>
            <span>Scroll to explore the app</span>
            <div className="as-meter"><i style={{ transform: `scaleY(${scrolled})` }} /></div>
          </div>
        </div>
      </div>
    </section>
  );
}
