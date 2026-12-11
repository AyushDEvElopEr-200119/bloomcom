"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";
import { BloomMark } from "./Logo";

const STEPS = [
  { k: "01", icon: "card", t: "Tap", d: "Pay with any card, UPI, wallet or cash on delivery. Saved methods check out in one tap." },
  { k: "02", icon: "lock", t: "Secure", d: "Payments run through certified gateways, so your card details never reach the store." },
  { k: "03", icon: "party", t: "Rewarded", d: "5% back as Bloom points on every order, plus member-only drops as you shop." },
];

/* Pinned section: the card turns in 3D as you scroll while three steps take turns. */
export default function CardStory() {
  const sec = useRef(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const s = sec.current; if (!s) return;
        const r = s.getBoundingClientRect();
        setP(Math.min(1, Math.max(0, -r.top / (s.offsetHeight - innerHeight))));
      });
    };
    on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, []);
  const step = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length));
  const rotY = -25 + p * 385;            // ends showing the front, after one full turn
  const rotX = 12 - Math.sin(p * Math.PI) * 18;
  const lift = Math.sin(p * Math.PI) * -30;
  return (
    <section className="card-story" ref={sec} style={{ "--p": p }}>
      <div className="cs-sticky">
        <div className="wrap cs-grid">
          <div className="cs-copy">
            <span className="eyebrow light"><i className="odot" />PAY SMARTER</span>
            <h2 className="cs-title">One tap.<br /><em>Three seconds.</em></h2>
            <ol className="cs-steps">
              {STEPS.map((s, i) => (
                <li key={s.k} className={i === step ? "on" : i < step ? "done" : ""}>
                  <span className="cs-ic"><Icon name={s.icon} size={18} /></span>
                  <div><b>{s.k} · {s.t}</b><p>{s.d}</p></div>
                </li>
              ))}
            </ol>
            <Link href="/shop" className="hb-btn">Try it at checkout <Icon name="arrow" size={16} /></Link>
          </div>
          <div className="cs-stage" data-cursor="Scroll">
            <div className="cs-glow" />
            <div className="cs-card" style={{ transform: `translateY(${lift}px) rotateX(${rotX}deg) rotateY(${rotY}deg)` }}>
              <div className="cs-face front">
                <div className="chip-gold" /><span className="contactless">)))</span>
                <div className="card-num">BLOOM PAY •••• 2026</div>
                <div className="card-foot"><span>PRIYA SHARMA<br /><small>VALID 12/30</small></span>
                  <BloomMark size={40} /></div>
              </div>
              <div className="cs-face back">
                <div className="cs-strip" />
                <div className="cs-cvv"><span>Tokenised</span><b>•••</b></div>
                <p>5% back in points · Member drops · Secure checkout</p>
              </div>
            </div>
            <div className="cs-badge" style={{ opacity: step === 2 ? 1 : 0 }}>+ 400 Bloom points</div>
          </div>
        </div>
        <div className="cs-progress"><i style={{ transform: `scaleX(${p})` }} /></div>
      </div>
    </section>
  );
}
