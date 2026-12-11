"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "./Store";
import Icon from "./Icon";
import { inr, off } from "@/lib/products";
export default function QuickView() {
  const { quick: p, setQuick, add } = useStore();
  const [c, setC] = useState(0); const [s, setS] = useState(0);
  const imgRef = useRef(null);
  useEffect(() => { setC(0); setS(0); }, [p]);
  // Escape closes the quick view, like the other overlays
  useEffect(() => {
    if (!p) return;
    const onKey = e => { if (e.key === "Escape") setQuick(null); };
    addEventListener("keydown", onKey); return () => removeEventListener("keydown", onKey);
  }, [p, setQuick]);
  return (
    <div className={`qv-ov ${p ? "show" : ""}`} onClick={() => setQuick(null)}>
      {p && <div className="qv" role="dialog" aria-modal="true" aria-label={p.name} onClick={e => e.stopPropagation()}>
        <button className="icon-btn qv-close" onClick={() => setQuick(null)} aria-label="Close"><Icon name="close" /></button>
        <img ref={imgRef} src={p.gallery[0]} alt="" style={{ filter: p.colors[c].f }} />
        <div className="qv-body">
          <span className="muted small">{p.cat}</span><h2>{p.name}</h2>
          <div className="price-lg"><b>{inr(p.price)}</b> <s className="muted">{inr(p.mrp)}</s> <span className="off">{off(p)}% off</span></div>
          <p className="muted">{p.desc}</p>
          <div className="opt"><span>Colour: <b>{p.colors[c].name}</b></span><div className="color-dots">{p.colors.map((x, i) => <button key={x.name} className={i === c ? "on" : ""} style={{ background: x.hex }} onClick={() => setC(i)} aria-label={x.name} />)}</div></div>
          {p.sizes && <div className="opt"><span>Size</span><div className="sizes">{p.sizes.map((x, i) => <button key={x} className={i === s ? "on" : ""} onClick={() => setS(i)}>{x}</button>)}</div></div>}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn btn-dark" onClick={() => { add(p, { color: p.colors[c].name, size: p.sizes?.[s], filter: p.colors[c].f }, imgRef.current); setQuick(null); }}>Add to bag</button>
            <Link className="btn btn-outline" href={`/product/${p.id}`} onClick={() => setQuick(null)}>Full details</Link>
          </div>
        </div>
      </div>}
    </div>
  );
}
