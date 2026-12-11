"use client";
import { useEffect, useState } from "react";
const u = id => `https://images.unsplash.com/${id}?w=1400&q=80&auto=format&fit=crop`;
const slides = [
  { tag: "Webinar", title: "Small shops, big reach", img: u("photo-1551836022-d5d88e9218df") },
  { tag: "Report", title: "New travel equation", img: u("photo-1488646953014-85cb44e25828") },
  { tag: "Story", title: "The match-day edit", img: u("photo-1574629810360-7efbbe195018") },
  { tag: "Story", title: "Built in a small business", img: u("photo-1556761175-b413da4baf72") },
  { tag: "Report", title: "Bloom Sustainability Report", img: u("photo-1542601906990-b4d3fb778b09") },
];
export default function StoryCarousel() {
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(true);
  const n = slides.length;
  useEffect(() => { if (!play) return; const t = setTimeout(() => setI(p => (p + 1) % n), 6000); return () => clearTimeout(t); }, [i, play, n]);
  return (
    <section className="story">
      <div className="story-arrows">
        <button onClick={() => setI((i - 1 + n) % n)} aria-label="Previous">←</button>
        <button onClick={() => setI((i + 1) % n)} aria-label="Next">→</button>
      </div>
      <div className="story-track" style={{ transform: `translateX(calc(${-i} * (var(--slide-w) + var(--gap))))` }}>
        {slides.map((s, k) => (
          <a key={k} href="/shop" className={`story-slide ${k === i ? "active" : ""}`}>
            <img src={s.img} alt="" />
            <div className="story-caption"><span className="chip">{s.tag}</span><span className="title-pill">{s.title}</span></div>
          </a>
        ))}
      </div>
      <div className="story-dots">
        {slides.map((_, k) => <button key={`${k}-${i}`} aria-label={`Slide ${k + 1}`} className={`sdot ${k === i ? "active" : ""} ${play ? "" : "paused"}`} onClick={() => setI(k)}><span /></button>)}
        <button className="play-btn" onClick={() => setPlay(!play)} aria-label={play ? "Pause" : "Play"}>{play ? "❚❚" : "▶"}</button>
      </div>
    </section>
  );
}
