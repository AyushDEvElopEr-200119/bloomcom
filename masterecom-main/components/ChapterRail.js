"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export const CHAPTERS = [
  { id: "discover", n: "01", label: "Discover" },
  { id: "shop", n: "02", label: "Shop" },
  { id: "pay", n: "03", label: "Pay" },
  { id: "belong", n: "04", label: "Belong" },
];

/* Fixed side rail: shows which chapter you're in and tints the page per chapter. */
export default function ChapterRail() {
  const [cur, setCur] = useState("");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const els = [...document.querySelectorAll("[data-chapter]")];
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) setCur(e.target.dataset.chapter); });
    }, { rootMargin: "-45% 0px -45% 0px" });
    els.forEach(el => io.observe(el));
    const onScroll = () => { if (scrollY < innerHeight * .6) setCur(""); };
    addEventListener("scroll", onScroll, { passive: true });
    return () => { io.disconnect(); removeEventListener("scroll", onScroll); document.body.removeAttribute("data-chapter"); };
  }, []);
  useEffect(() => { cur ? document.body.setAttribute("data-chapter", cur) : document.body.removeAttribute("data-chapter"); }, [cur]);
  const jump = id => document.getElementById(`ch-${id}`)?.scrollIntoView({ behavior: "smooth" });
  if (!mounted) return null;
  // portal: the page wrapper is transformed, which would break position:fixed
  return createPortal(
    <nav className={`chapter-rail ${cur ? "show" : ""}`} aria-label="Page chapters">
      {CHAPTERS.map(c => (
        <button key={c.id} className={cur === c.id ? "on" : ""} onClick={() => jump(c.id)} aria-current={cur === c.id ? "step" : undefined}>
          <span className="cr-n">{c.n}</span><span className="cr-l">{c.label}</span>
        </button>
      ))}
    </nav>,
    document.body
  );
}
