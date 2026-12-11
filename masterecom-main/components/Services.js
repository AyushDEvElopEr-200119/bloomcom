"use client";
import { useEffect, useRef } from "react";
import Reveal from "./Reveal";
const u = id => `https://images.unsplash.com/${id}?w=800&q=80&auto=format&fit=crop`;
const items = [
  { k: "SERVICES", t: "Insights & Intelligence", img: u("photo-1573164713988-8665fc963095"), shape: "pill", side: "left" },
  { k: "SOLUTIONS", t: "Consumer and Commercial Payments", img: u("photo-1556742111-a301076d9d18"), shape: "circle", side: "right" },
  { k: "SOLUTIONS", t: "Money Movement", img: u("photo-1601597111158-2fceff292cdc"), shape: "pill", side: "left" },
  { k: "SERVICES", t: "Cybersecurity & Fraud Prevention", img: u("photo-1550751827-4bd374c3f58b"), shape: "circle", side: "right" },
  { k: "SERVICES", t: "Consumer Acquisition & Engagement", img: u("photo-1556740758-90de374c12ad"), shape: "pill", side: "left" },
  { k: "SERVICES", t: "Open Finance", img: u("photo-1460925895917-afdab827c52f"), shape: "circle", side: "right" },
];
export default function Services() {
  const wrap = useRef(null);
  useEffect(() => {
    const on = () => wrap.current?.querySelectorAll("[data-speed]").forEach(el => {
      const r = el.getBoundingClientRect(); const c = r.top + r.height / 2 - innerHeight / 2;
      el.style.transform = `translateY(${c * -parseFloat(el.dataset.speed)}px)`;
    });
    on(); addEventListener("scroll", on, { passive: true }); return () => removeEventListener("scroll", on);
  }, []);
  return (
    <section className="services" ref={wrap}>
      <svg className="arcs" viewBox="0 0 1200 2600" preserveAspectRatio="none" aria-hidden>
        <path d="M-100 700 C 300 200, 900 200, 1300 900" />
        <path d="M1300 1300 C 900 900, 200 1100, -100 1700" />
        <path d="M-100 2100 C 400 1600, 1000 1800, 1300 2500" />
      </svg>
      {items.map((s, k) => (
        <div key={s.t} className={`svc svc-${s.side}`}>
          <Reveal>
            <a href="#" className={`svc-media ${s.shape}`} data-speed={s.side === "left" ? 0.08 : 0.15}>
              <img src={s.img} alt="" /><span className="arrow-btn">→</span>
            </a>
            <div className="svc-label"><span className="eyebrow"><i className="odot" />{s.k}</span><h3>{s.t}</h3></div>
          </Reveal>
        </div>
      ))}
    </section>
  );
}
