"use client";
import { useEffect, useRef, useState , useMemo } from "react";
import Link from "next/link";
import Icon from "./Icon";
import { BloomMark } from "./Logo";
import { useStore } from "./Store";
import { products, categories, inr, off, img } from "@/lib/products";

const INTERVAL = 10000;
// Full-screen film. Swap for your own file (e.g. /public/hero.mp4 -> "/hero.mp4") whenever you like.
const FILM = "https://videos.pexels.com/video-files/3015510/3015510-hd_1920_1080_24fps.mp4";
const FILM_POSTER = img("photo-1507608616759-54f48f0af0ee", 1800);
const POSTER = img("photo-1556742049-0cfed4f6a45d", 1400);
const find = id => products.find(p => p.id === id) || products[0];

/* 0 — Full-screen film */
function SlideFilm() {
  const v = useRef(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const toggle = () => { const el = v.current; el.paused ? el.play() : el.pause(); setPlaying(!el.paused); };
  // inside the app preview the film stays still; only scrolling moves things there
  useEffect(() => { if (document.documentElement.classList.contains("embed")) { v.current?.pause(); setPlaying(false); } }, []);
  return (
    <div className="hs-film">
      <video ref={v} src={FILM} poster={FILM_POSTER} autoPlay muted={muted} loop playsInline preload="auto" />
      <div className="hf-inner wrap">
        <span className="hf-kicker"><i />Bloom Moments</span>
        <h1 className="hf-title">
          {["Go", "further.", "Shop", "in bloom."].map((w, n) => <span key={n} style={{ animationDelay: `${200 + n * 120}ms` }}>{w}</span>)}
        </h1>
        <div className="hf-foot">
          <p>Travel, shop and collect moments, with points on every order you place.</p>
          <div className="hf-ctas">
            <Link className="hb-btn" href="/shop">Start shopping <Icon name="arrow" size={16} /></Link>
            <Link className="hf-ghost" href="/#moments">Explore moments</Link>
          </div>
        </div>
      </div>
      <div className="hf-controls">
        <button onClick={toggle} aria-label={playing ? "Pause video" : "Play video"}><Icon name={playing ? "pause" : "play"} size={16} /></button>
        <button onClick={() => setMuted(!muted)} aria-label={muted ? "Unmute" : "Mute"}><Icon name={muted ? "mute" : "sound"} size={16} /></button>
      </div>
      <span className="hf-scroll" aria-hidden>Scroll</span>
    </div>
  );
}

/* 1 — Bento grid */
function SlideBento() {
  const { setFavCat } = useStore();
  const p = find(1);
  return (
    <div className="hero-bento">
      <div className="hb-copy">
        <span className="hb-tag"><i />New season · 2026</span>
        <h2>Everything<br />you love,<br /><em>in bloom.</em></h2>
        <p>Curated finds and member-only deals, delivered across India.</p>
        <div className="hb-ctas">
          <Link className="hb-btn" href="/shop">Start shopping <Icon name="arrow" size={16} /></Link>
          <Link className="hb-link" href="/#deals">View deals</Link>
        </div>
        <div className="hb-cats">
          {categories.slice(0, 4).map(c => <Link key={c.name} href={`/shop?cat=${encodeURIComponent(c.name)}`} onClick={() => setFavCat(c.name)}><img src={c.img} alt="" />{c.name}</Link>)}
        </div>
      </div>
      <div className="hb-media">
        <img className="kenburns" src={POSTER} alt="Customer paying with a phone at checkout" />
        <span className="hb-place">Contactless checkout</span>
        <div className="hb-pay">
          <span className="hb-pay-icon"><Icon name="check" size={16} /></span>
          <div><b>Tap. Pay. Done.</b><span>Paid {inr(p.price)} in 1 tap</span></div>
        </div>
      </div>
      <Link href={`/product/${p.id}`} className="hb-prod hb-p1">
        <img src={p.img} alt="" />
        <div><b>{p.name}</b><span>{inr(p.price)}</span></div>
      </Link>
      <div className="hb-offer">
        <BloomMark size={30} />
        <strong>20%</strong>
        <p>off your first order with code BLOOM20</p>
      </div>
    </div>
  );
}

/* 2 — Full-bleed editorial */
function SlideEditorial() {
  return (
    <div className="hs-editorial">
      <img className="kenburns" src={img("photo-1469334031218-e382a71b716b", 1800)} alt="" />
      <div className="he-inner wrap">
        <span className="he-kicker">The Fashion Edit — Vol. 04</span>
        <h2>Wear the<br /><em>moment.</em></h2>
        <div className="he-foot">
          <p>Linen, leather and light layers for a season that moves with you.</p>
          <Link className="he-btn" href="/shop?cat=Fashion">Shop fashion <Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </div>
  );
}

/* 3 — Product spotlight */
function SlideSpotlight() {
  const p = find(2);
  const { add } = useStore();
  return (
    <div className="hs-spot">
      <div className="hsp-copy">
        <span className="hsp-badge">Deal of the day · {off(p)}% off</span>
        <h2>{p.name}</h2>
        <p>Track your health, pay with a tap and stay connected — all from your wrist.</p>
        <div className="hsp-price"><b>{inr(p.price)}</b><s>{inr(p.mrp)}</s></div>
        <div className="hsp-ctas">
          {add && <button className="hsp-btn" onClick={e => add(p, {}, e.currentTarget)}>Add to bag</button>}
          <Link className="hsp-link" href={`/product/${p.id}`}>View details →</Link>
        </div>
        <div className="hsp-meta"><span>★ {p.rating}</span><span>{p.reviews} reviews</span><span>Free delivery</span></div>
      </div>
      <div className="hsp-stage">
        <div className="hsp-ring" />
        <img src={p.gallery[0]} alt={p.name} />
        <span className="hsp-chip c1">Tap to pay</span>
        <span className="hsp-chip c2">5% cashback</span>
      </div>
    </div>
  );
}

/* 4 — Category mosaic */
function SlideMosaic() {
  const { setFavCat } = useStore();
  return (
    <div className="hs-mosaic">
      <div className="hm-head">
        <h2>Shop by<br /><em>what moves you.</em></h2>
        <Link className="hb-btn" href="/shop">Explore all <Icon name="arrow" size={16} /></Link>
      </div>
      <div className="hm-grid">
        {categories.slice(0, 6).map((c, i) => (
          <Link key={c.name} href={`/shop?cat=${encodeURIComponent(c.name)}`} className={`hm-tile t${i}`} onClick={() => setFavCat(c.name)} style={{ animationDelay: `${i * 70}ms` }}>
            <img src={c.img} alt="" />
            <span>{c.name}<Icon name="arrow" size={14} /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}

const BASE_SLIDES = [
  { label: "Experiences", C: SlideFilm, dark: true },
  { label: "In bloom", C: SlideBento },
  { label: "Fashion edit", C: SlideEditorial, dark: true },
  { label: "Deal of the day", C: SlideSpotlight },
  { label: "Categories", C: SlideMosaic },
];

/* "Homepage hero" banners from Supervision › Storefront › Banners, shown as slides in the editorial style */
const bannerSlide = b => function SlideBanner() {
  return (
    <div className="hs-editorial">
      <img className="kenburns" src={b.image} alt="" />
      <div className="he-inner wrap">
        {b.subtitle && <span className="he-kicker">{b.subtitle}</span>}
        <h2>{b.title}</h2>
        {b.link && <div className="he-foot"><span /><Link className="he-btn" href={b.link}>Shop now <Icon name="arrow" size={16} /></Link></div>}
      </div>
    </div>
  );
};

export default function HeroMedia({ banners = [] }) {
  const SLIDES = useMemo(() => [BASE_SLIDES[0], ...banners.map(b => ({ label: b.title.length > 18 ? b.title.slice(0, 17) + "…" : b.title, C: bannerSlide(b), dark: true })), ...BASE_SLIDES.slice(1)], [banners]);
  const [i, setI] = useState(0);
  const [prev, setPrev] = useState(-1);
  const [paused, setPaused] = useState(false);
  const go = n => { if (n === i) return; setPrev(i); setI(n); };
  useEffect(() => {
    if (paused || document.documentElement.classList.contains("embed")) return; // inside the app preview, only scrolling moves things
    const t = setTimeout(() => go((i + 1) % SLIDES.length), INTERVAL);
    return () => clearTimeout(t);
  });
  useEffect(() => {
    if (prev < 0) return;
    const t = setTimeout(() => setPrev(-1), 1000); // keep the outgoing slide mounted for the cross-fade
    return () => clearTimeout(t);
  }, [prev]);
  useEffect(() => {
    const vis = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, []);
  return (
    <section className={`hero-rotator ${SLIDES[i].dark ? "is-full" : ""} ${paused ? "is-paused" : ""}`} aria-roledescription="carousel">
      <div className="hr-stage">
        {SLIDES.map(({ C, label }, n) => (
          <div key={n} className={`hr-slide ${n === i ? "on" : ""} ${n === prev ? "out" : ""}`} aria-hidden={n !== i} aria-label={label}>
            {(n === i || n === prev) && <C />}
          </div>
        ))}
      </div>
      <div className="hr-nav" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        {SLIDES.map((s, n) => (
          <button key={n} className={n === i ? "on" : ""} onClick={() => go(n)} aria-label={`Show ${s.label}`}>
            <span className="hr-label">{s.label}</span>
            <span className="hr-bar"><i key={`${i}-${n}`} style={{ animationDuration: `${INTERVAL}ms` }} /></span>
          </button>
        ))}
      </div>
    </section>
  );
}
