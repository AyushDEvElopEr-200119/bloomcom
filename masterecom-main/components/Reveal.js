"use client";
import { useEffect, useRef, useState } from "react";
// Fades content in when it enters the viewport. Built so content can never stay hidden:
// it shows immediately if already on screen, on any intersection at all, and after a safety timeout.
export default function Reveal({ children, delay = 0, className = "", as: Tag = "div", style }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = () => setShown(true);
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight && r.bottom > 0) { requestAnimationFrame(show); return; }
    if (typeof IntersectionObserver === "undefined") { show(); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { show(); io.disconnect(); } }, { threshold: 0, rootMargin: "0px 0px -40px 0px" });
    io.observe(el);
    // fallback for browsers/scrollers where the observer misses a fast jump
    const onScroll = () => { const b = el.getBoundingClientRect(); if (b.top < innerHeight && b.bottom > 0) { show(); cleanup(); } };
    const cleanup = () => { io.disconnect(); removeEventListener("scroll", onScroll); };
    addEventListener("scroll", onScroll, { passive: true });
    return cleanup;
  }, []);
  // safety net: if the animation clock stalls (busy or throttled tab), force the content visible
  useEffect(() => { if (!shown) return; const t = setTimeout(() => setDone(true), 1200 + delay); return () => clearTimeout(t); }, [shown]);
  return <Tag ref={ref} className={`reveal ${shown ? "in" : ""} ${done ? "done" : ""} ${className}`} style={{ ...style, transitionDelay: shown ? `${delay}ms` : undefined }}>{children}</Tag>;
}
