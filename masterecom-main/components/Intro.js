"use client";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";
/* Bloom petals open, then the page is revealed. Shown once per session. */
export default function Intro() {
  const [state, setState] = useState("hidden");
  useEffect(() => {
    if (document.documentElement.classList.contains("embed")) return;
    if (sessionStorage.getItem("intro") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    sessionStorage.setItem("intro", 1); setState("play");
    const t = setTimeout(() => setState("out"), 1700), t2 = setTimeout(() => setState("hidden"), 2500);
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, []);
  if (state === "hidden") return null;
  return <div className={`intro-ov ${state}`}><div className="intro-logo">{[0, 1, 2, 3, 4].map(k => <i key={k} style={{ "--k": k }} />)}<b /></div><p>{brand.tagline}</p></div>;
}
