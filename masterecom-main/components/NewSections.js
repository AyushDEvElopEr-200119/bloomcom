"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Reveal from "./Reveal";
import Icon from "./Icon";
import { useStore } from "./Store";
import { products, getProduct, inr, off, img } from "@/lib/products";

const Eyebrow = ({ children }) => <span className="eyebrow"><i className="odot" />{children}</span>;
const addOpts = p => ({ color: p.colors[0]?.name, size: p.sizes?.[0], filter: p.colors[0]?.f });
// small deterministic "random" so server and browser agree
const seeded = n => { const x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); };

/* ───────────── 1. "Describe it" smart search ───────────── */
const KEYWORDS = {
  Electronics: ["gadget", "tech", "music", "audio", "headphone", "speaker", "watch", "camera", "photo", "phone", "desk", "work"],
  Fashion: ["outfit", "wear", "clothes", "shirt", "shoes", "sneaker", "sunglasses", "style", "wedding", "party"],
  "Home & Living": ["home", "house", "lamp", "decor", "room", "apartment", "living", "desk"],
  Travel: ["travel", "trip", "trek", "trekking", "hiking", "bag", "backpack", "holiday", "outdoor"],
  Beauty: ["skin", "skincare", "beauty", "self-care", "spa", "mom", "wife", "pamper"],
  Sports: ["sport", "gym", "fitness", "run", "running", "yoga", "workout", "trek", "trekking", "outdoor"],
};
const STOP = new Set(["gift","gifts","for","who","loves","love","likes","under","below","with","and","the","something","nice","my","his","her","our","some","want","need","good","best","new","less","than","within","upto"]);
function searchProducts(q) {
  const text = q.toLowerCase();
  const budgetMatch = text.replace(/,/g, "").match(/(?:under|below|less than|upto|up to|within|₹|rs\.?)\s*₹?\s*(\d{3,6})/);
  const budget = budgetMatch ? Number(budgetMatch[1]) : null;
  const words = text.split(/[^a-z&-]+/).filter(w => w.length > 2 && !STOP.has(w));
  const scored = products.map(p => {
    let s = 0;
    const hay = `${p.name} ${p.cat}`.toLowerCase();
    words.forEach(w => { if (hay.includes(w)) s += 3; if ((KEYWORDS[p.cat] || []).includes(w)) s += 4; });
    if (!s) return { p, s: 0 };
    const over = budget && p.price > budget ? (p.price - budget) / budget : 0;
    s -= over > .25 ? 5 : over * 6;
    s += p.rating / 5;
    return { p, s, over: over > 0 };
  }).filter(x => x.s > 1).sort((a, b) => b.s - a.s).slice(0, 4);
  const top = scored[0]?.s || 1;
  return scored.map(x => ({ ...x, match: Math.round(70 + 29 * (x.s / top)) }));
}
export function SmartSearch() {
  const { user } = useStore();
  if (!user) return null;
  return <SmartSearchInner />;
}
function SmartSearchInner() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const { add } = useStore();
  const tries = ["A gift for my dad who loves trekking, under ₹3,000", "Desk setup for work from home", "Running and yoga gear", "Something nice for my mom under ₹3,000"];
  const run = text => {
    const t = (text ?? q).trim();
    if (!t) { setErr("Describe what you're looking for first."); return; }
    setErr(""); setQ(t); setRes(searchProducts(t));
  };
  return (
    <section className="wrap shop-sec smart" id="smart-search">
      <Reveal><Eyebrow>SMART SEARCH</Eyebrow></Reveal>
      <Reveal as="h2" className="mega sm" delay={100}>Tell us what you need</Reveal>
      <form className="smart-box" onSubmit={e => { e.preventDefault(); run(); }}>
        <Icon name="search" size={20} />
        <input value={q} onChange={e => { setQ(e.target.value); setErr(""); }} placeholder="A gift for my dad who loves trekking, under ₹3,000" aria-label="Describe what you're looking for" />
        <button className="smart-go">Find it <span aria-hidden>✦</span></button>
      </form>
      {err && <p className="smart-err">{err}</p>}
      <div className="smart-tries"><span className="muted small">Try:</span>{tries.map(t => <button key={t} type="button" onClick={() => run(t)}>{t}</button>)}</div>
      {res && (res.length ? (
        <div className="smart-res">
          {res.map(({ p, match, over }, k) => (
            <div key={p.id} className="smart-item" style={{ animationDelay: `${k * 80}ms` }}>
              <Link href={`/product/${p.id}`}><img src={p.img} alt="" /></Link>
              <div><Link href={`/product/${p.id}`}><b>{p.name}</b></Link><span>{inr(p.price)} · {over ? <i className="smart-over">a little over budget</i> : <em>{match}% match</em>}</span></div>
              <button className="icon-btn" aria-label={`Add ${p.name} to bag`} onClick={e => add(p, addOpts(p), e.currentTarget.parentElement.querySelector("img"))}><Icon name="plus" size={14} /></button>
            </div>
          ))}
        </div>
      ) : <p className="muted smart-none">No close matches yet. Try naming a category, a person or a budget.</p>)}
    </section>
  );
}

/* ───────────── 2. Shop by occasion ───────────── */
const OCCASIONS = [
  { name: "Wedding season", img: "photo-1519741497674-611481863552", ids: [11, 3, 7, 8, 2] },
  { name: "Monsoon ready", img: "photo-1501691223387-dd0500403074", ids: [6, 10, 9, 1] },
  { name: "First home", img: "photo-1484101403633-562f891dc89a", ids: [5, 10, 4, 12] },
  { name: "Work from home", img: "photo-1498049794561-7780e7231661", ids: [1, 2, 5, 10] },
  { name: "Gifting", img: "photo-1513885535751-8b9238bd345a", ids: [8, 4, 7, 2, 1] },
];
export function Occasions() {
  const [on, setOn] = useState(0);
  const { add } = useStore();
  const occ = OCCASIONS[on];
  const list = occ.ids.map(getProduct).filter(Boolean);
  return (
    <section className="wrap shop-sec occ">
      <Reveal><Eyebrow>SHOP BY OCCASION</Eyebrow></Reveal>
      <Reveal as="h2" className="mega sm" delay={100}>What's coming up?</Reveal>
      <div className="occ-grid">
        {OCCASIONS.map((o, i) => (
          <button key={o.name} className={`occ-tile t${i} ${i === on ? "on" : ""}`} onClick={() => setOn(i)} aria-pressed={i === on}>
            <img src={img(o.img, i === 0 ? 900 : 600)} alt="" />
            <span>{o.name}{i === 0 && <small> · {o.ids.length} picks</small>}<Icon name="arrow" size={14} /></span>
          </button>
        ))}
      </div>
      <div className="occ-picks" key={on}>
        <b className="occ-title">{occ.name} picks</b>
        <div className="occ-row">
          {list.map((p, k) => (
            <div key={p.id} className="occ-pick" style={{ animationDelay: `${k * 60}ms` }}>
              <Link href={`/product/${p.id}`}><img src={p.img} alt="" /></Link>
              <div><b>{p.name}</b><span>{inr(p.price)}</span></div>
              <button className="icon-btn" aria-label={`Add ${p.name} to bag`} onClick={e => add(p, addOpts(p), e.currentTarget.parentElement.querySelector("img"))}><Icon name="plus" size={14} /></button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────────── 3. Daily drop ───────────── */
export function DailyDrop() {
  const { add } = useStore();
  const [now, setNow] = useState(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const day = Math.floor((now ?? 0) / 864e5);
  const p = products[(day * 7) % products.length];
  const price = Math.round(p.price * 0.5 / 10) * 10 - 1;
  const end = new Date(now ?? 0); end.setHours(23, 59, 59, 999);
  const left = now == null ? null : Math.max(0, end - now);
  const parts = left == null ? ["--", "--", "--"] : [3600000, 60000, 1000].map((d, i) => String(Math.floor(left / d) % (i ? 60 : 24)).padStart(2, "0"));
  const startOfDay = new Date(now ?? 0); startOfDay.setHours(0, 0, 0, 0);
  const dayDone = now == null ? .5 : (now - startOfDay) / 864e5;
  const total = 200, unitsLeft = Math.max(6, Math.round(total * (1 - dayDone * .85)));
  return (
    <section className="wrap shop-sec">
      <Reveal className="drop">
        <div className="drop-copy">
          <span className="eyebrow light"><i className="odot" />TODAY'S DROP</span>
          <h2 className="drop-name">{p.name}</h2>
          <div className="drop-price"><b>{inr(price)}</b><s>{inr(p.mrp)}</s><span className="off">{Math.round((1 - price / p.mrp) * 100)}% off</span></div>
          <div className="countdown dark">{["Hours", "Mins", "Secs"].map((l, i) => <div key={l}><b>{parts[i]}</b><span>{l}</span></div>)}</div>
          <p className="drop-left">Only {unitsLeft} of {total} left</p>
          <div className="drop-bar"><i style={{ width: `${(1 - unitsLeft / total) * 100}%` }} /></div>
          <button className="hb-btn" onClick={e => add({ ...p, price }, addOpts(p), e.currentTarget.closest(".drop").querySelector(".drop-img img"))}>Grab it now <Icon name="arrow" size={16} /></button>
        </div>
        <Link href={`/product/${p.id}`} className="drop-img"><img src={p.gallery[0]} alt={p.name} /><span className="drop-stamp">1 day<br />only</span></Link>
      </Reveal>
    </section>
  );
}

/* ───────────── 4. Compare ───────────── */
const SPECS = {
  delivery: p => (p.id % 3 === 0 ? "Today" : p.id % 3 === 1 ? "Tomorrow" : "2 days"),
  deliveryRank: p => p.id % 3,
};
function Picker({ value, onChange, other, label }) {
  return (
    <select value={value} onChange={e => onChange(Number(e.target.value))} aria-label={label}>
      {products.map(p => <option key={p.id} value={p.id} disabled={p.id === other}>{p.name}</option>)}
    </select>
  );
}
export function Compare() {
  const [a, setA] = useState(1), [b, setB] = useState(10);
  const { add } = useStore();
  const A = getProduct(a), B = getProduct(b);
  const rows = [
    ["Price", p => inr(p.price), (x, y) => x.price < y.price],
    ["You save", p => `${off(p)}%`, (x, y) => off(x) > off(y)],
    ["Rating", p => `${p.rating} ★`, (x, y) => x.rating > y.rating],
    ["Reviews", p => p.reviews.toLocaleString("en-IN"), (x, y) => x.reviews > y.reviews],
    ["Delivery", SPECS.delivery, (x, y) => SPECS.deliveryRank(x) === 0 && SPECS.deliveryRank(y) !== 0],
    ["Colours", p => p.colors.length, (x, y) => x.colors.length > y.colors.length],
  ];
  const wins = (x, y) => rows.filter(r => r[2](x, y)).length;
  const col = (p, q, set, label) => (
    <div className="cmp-col">
      <Picker value={p.id} onChange={set} other={q.id} label={label} />
      <Link href={`/product/${p.id}`} className="cmp-img"><img src={p.img} alt={p.name} /></Link>
      <ul>{rows.map(([k, f, better]) => <li key={k} className={better(p, q) ? "win" : ""}><span>{k}</span><b>{f(p)}{better(p, q) && <Icon name="check" size={14} />}</b></li>)}</ul>
      <button className="btn btn-dark full" onClick={e => add(p, addOpts(p), e.currentTarget.parentElement.querySelector("img"))}>Add to bag</button>
    </div>
  );
  return (
    <section className="wrap shop-sec cmp">
      <Reveal><Eyebrow>COMPARE</Eyebrow></Reveal>
      <Reveal as="h2" className="mega sm" delay={100}>Can't decide? Put them side by side</Reveal>
      <div className="cmp-grid">
        {col(A, B, setA, "First product")}
        <div className="cmp-vs">
          <span>VS</span>
          <button className="icon-btn" aria-label="Swap products" onClick={() => { setA(b); setB(a); }}>⇄</button>
          <small>{wins(A, B) === wins(B, A) ? "Even match" : `${(wins(A, B) > wins(B, A) ? A : B).name.split(" ")[0]} wins ${Math.max(wins(A, B), wins(B, A))} of ${rows.length}`}</small>
        </div>
        {col(B, A, setB, "Second product")}
      </div>
    </section>
  );
}

/* ───────────── 5. Price watch ───────────── */
function history(p) {
  // 8 weekly points ending at today's price
  const pts = Array.from({ length: 8 }, (_, i) => Math.round(p.price * (1 + (seeded(p.id * 13 + i) - .35) * .22)));
  pts[7] = p.price; return pts;
}
function Spark({ pts, down }) {
  const min = Math.min(...pts), max = Math.max(...pts), r = max - min || 1;
  const d = pts.map((v, i) => `${(i / (pts.length - 1)) * 200},${32 - ((v - min) / r) * 28 + 2}`).join(" ");
  return <svg className={`spark ${down ? "down" : ""}`} viewBox="0 0 200 36" preserveAspectRatio="none" aria-hidden><polyline points={d} /></svg>;
}
export function PriceWatch() {
  const { recent, wish, add } = useStore();
  const ids = [...new Set([...wish, ...recent])].slice(0, 6);
  const mine = ids.length > 0;
  const list = (mine ? ids.map(getProduct) : [products[1], products[2], products[3]]).filter(Boolean);
  return (
    <section className="wrap shop-sec watch">
      <div className="shop-head">
        <div><Reveal><Eyebrow>YOUR PRICE WATCH</Eyebrow></Reveal><Reveal as="h2" className="mega sm" delay={100}>Prices you're watching</Reveal></div>
        <p className="muted">{mine ? "From your wishlist and recently viewed." : "Save or view products to build your own watch list. Here are today's movers."}</p>
      </div>
      <div className="watch-grid">
        {list.map(p => {
          const h = history(p), low = Math.min(...h), first = h[0];
          const lowest = p.price <= low, drop = first - p.price;
          const status = lowest ? ["good", `Lowest in 60 days`] : drop > 0 ? ["good", `↓ ${inr(drop)} since last month`] : p.id % 4 === 0 ? ["hot", "Back in stock · selling fast"] : ["flat", "Steady price"];
          return (
            <Reveal key={p.id} className="watch-card">
              <Link href={`/product/${p.id}`}><img src={p.img} alt="" /></Link>
              <div className="watch-info">
                <Link href={`/product/${p.id}`}><b>{p.name}</b></Link>
                <span className={`watch-st ${status[0]}`}>{status[1]}</span>
                <Spark pts={h} down={drop > 0} />
                <div className="watch-foot"><b>{inr(p.price)}</b><button className="btn btn-dark sm" onClick={e => add(p, addOpts(p), e.currentTarget.closest(".watch-card").querySelector("img"))}>Add</button></div>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

/* ───────────── 6a. Shoppable customer photos ───────────── */
const SHOTS = [
  { img: "photo-1517841905240-472988babdf9", id: 7, by: "@ananya.r" },
  { img: "photo-1484101403633-562f891dc89a", id: 5, by: "@homebykabir" },
  { img: "photo-1524805444758-089113d48a6d", id: 2, by: "@vikram.t" },
  { img: "photo-1601925260368-ae2f83cf8b7f", id: 12, by: "@meera.flows" },
  { img: "photo-1553062407-98eeb64c6a62", id: 6, by: "@saratravels" },
];
export function ShotByYou() {
  const { add } = useStore();
  return (
    <section className="wrap shop-sec shots">
      <div className="shop-head">
        <div><Reveal><Eyebrow>#SHOTBYYOU</Eyebrow></Reveal><Reveal as="h2" className="mega sm" delay={100}>Real buyers, real photos</Reveal></div>
        <p className="muted">Tag us after your order arrives. Tap + to shop what you see.</p>
      </div>
      <div className="shots-grid">
        {SHOTS.map((s, k) => {
          const p = getProduct(s.id);
          return (
            <Reveal key={s.img} delay={k * 80} className={`shot s${k}`}>
              <img src={img(s.img, 600)} alt={`Customer photo with ${p.name}`} />
              <span className="shot-by">{s.by}</span>
              <div className="shot-tag">
                <div><b>{p.name}</b><span>{inr(p.price)}</span></div>
                <button aria-label={`Add ${p.name} to bag`} onClick={e => add(p, addOpts(p), e.currentTarget.closest(".shot").querySelector("img"))}><Icon name="plus" size={14} /></button>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

/* ───────────── 6b. Live order tracker (only when you have an order) ───────────── */
const STAGES = ["Placed", "Packed", "On the way", "Delivered"];
export function OrderTracker() {
  const { orders, user } = useStore();
  const [now, setNow] = useState(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const o = orders?.[0];
  if (!user || !o || now == null) return null;
  const hrs = (now - o.at) / 36e5;
  const stage = hrs < .5 ? 0 : hrs < 4 ? 1 : hrs < 30 ? 2 : 3;
  if (stage === 3 && hrs > 72) return null;           // stop showing a few days after delivery
  const route = Math.min(1, stage < 2 ? .1 * (stage + 1) : .3 + ((hrs - 4) / 26) * .7);
  const eta = new Date(o.at + 30 * 36e5);
  const fmtH = h => `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}`;
  const etaText = stage === 3 ? "Delivered" : `Arriving ${eta.toDateString() === new Date(now).toDateString() ? "today" : "tomorrow"}, ${fmtH(eta.getHours())} – ${fmtH(eta.getHours() + 2)}`;
  const first = o.items?.[0];
  // points along the route path for the moving van
  const path = "M40 190 C120 190 130 150 210 150 S300 60 440 60";
  return (
    <section className="wrap shop-sec">
      <Reveal className="track">
        <div className="track-copy">
          <Eyebrow>YOUR ORDER · {o.id}</Eyebrow>
          <h3 className="track-eta">{etaText}</h3>
          {first && <div className="track-item"><img src={first.img} alt="" /><span>{first.name}{o.items.length > 1 && ` + ${o.items.length - 1} more`}</span></div>}
          <ol className="track-steps">{STAGES.map((s, i) => <li key={s} className={i <= stage ? "done" : ""}><i /><span>{s}</span></li>)}</ol>
          <Link href={`/account/orders/${o.id}`} className="btn btn-outline sm">Order details</Link>
        </div>
        <div className="track-map" aria-hidden>
          <svg viewBox="0 0 480 230" preserveAspectRatio="xMidYMid slice">
            <path d="M0 60 H480 M0 150 H480 M120 0 V230 M300 0 V230 M410 0 V230" className="tm-road" />
            <path d={path} className="tm-route" />
            <path d={path} className="tm-done" pathLength="1" style={{ strokeDashoffset: 1 - route }} />
            <circle cx="440" cy="60" r="11" className="tm-home" />
            <circle r="13" className="tm-van" style={{ offsetPath: `path("${path}")`, offsetDistance: `${route * 100}%` }} />
          </svg>
          <span className="tm-chip">🚚 {stage === 3 ? "Delivered" : `${Math.max(.4, (1 - route) * 9).toFixed(1)} km away`}</span>
        </div>
      </Reveal>
    </section>
  );
}
