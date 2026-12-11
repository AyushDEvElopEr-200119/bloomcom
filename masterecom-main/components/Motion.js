"use client";
import { useEffect, useRef } from "react";
/* Scroll progress bar, cursor follower and magnetic buttons */
export default function Motion() {
  const bar = useRef(null), dot = useRef(null), ring = useRef(null), top = useRef(null);
  useEffect(() => {
    if (document.documentElement.classList.contains("embed")) return;
    const onScroll = () => { const h = document.documentElement, p = h.scrollTop / (h.scrollHeight - h.clientHeight); bar.current.style.transform = `scaleX(${p})`;
      top.current.style.setProperty("--p", p); top.current.classList.toggle("show", h.scrollTop > innerHeight); };
    let mx = 0, my = 0, rx = 0, ry = 0, raf;
    const onMove = e => {
      mx = e.clientX; my = e.clientY; dot.current.style.transform = `translate(${mx}px,${my}px)`;
      const hov = e.target.closest("a,button"); const lab = e.target.closest("[data-cursor]");
      ring.current.classList.toggle("big", !!hov && !lab); ring.current.classList.toggle("label", !!lab);
      ring.current.dataset.label = lab ? lab.dataset.cursor : "";
      const m = e.target.closest(".btn,.magnetic,.icon-btn");
      document.querySelectorAll(".mag-on").forEach(el => { if (el !== m) { el.style.transform = ""; el.classList.remove("mag-on"); } });
      if (m) { const r = m.getBoundingClientRect(); m.classList.add("mag-on"); m.style.transform = `translate(${(mx - r.left - r.width / 2) * .25}px,${(my - r.top - r.height / 2) * .35}px)`; }
    };
    const loop = () => { rx += (mx - rx) * .15; ry += (my - ry) * .15; ring.current.style.transform = `translate(${rx}px,${ry}px)`; raf = requestAnimationFrame(loop); };
    addEventListener("scroll", onScroll, { passive: true });
    if (matchMedia("(hover:hover)").matches) { addEventListener("mousemove", onMove); loop(); document.body.classList.add("has-cursor"); }
    return () => { removeEventListener("scroll", onScroll); removeEventListener("mousemove", onMove); cancelAnimationFrame(raf); };
  }, []);
  return <><div className="progress" ref={bar} /><div className="cur-dot" ref={dot} /><div className="cur-ring" ref={ring}><i /></div>
    <button className="to-top" ref={top} aria-label="Back to top" onClick={() => scrollTo({ top: 0, behavior: "smooth" })}>
      <svg viewBox="0 0 48 48" aria-hidden><circle cx="24" cy="24" r="21" /><circle className="tt-p" cx="24" cy="24" r="21" pathLength="1" /></svg><span>↑</span>
    </button></>;
}
