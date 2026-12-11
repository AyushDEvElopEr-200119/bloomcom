"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { brand } from "@/lib/brand";
import { useStore } from "./Store";
import { inr } from "@/lib/products";
import { fmtAddress } from "./AddressForm";
import { pointsEarned } from "@/lib/services/orders";
/* Confetti burst in brand colours drawn on a canvas */
function confetti(canvas) {
  const ctx = canvas.getContext("2d"); const W = canvas.width = innerWidth, H = canvas.height = innerHeight;
  const cols = [brand.colors.brand1, brand.colors.mid, brand.colors.brand2, brand.colors.ink];
  const ps = Array.from({ length: 180 }, () => ({ x: W / 2, y: H * .45, vx: (Math.random() - .5) * 18, vy: Math.random() * -16 - 4, r: Math.random() * 6 + 4, c: cols[Math.floor(Math.random() * 4)], a: Math.random() * 6, va: (Math.random() - .5) * .3, circle: Math.random() > .5 }));
  let f = 0, id;
  const draw = () => { ctx.clearRect(0, 0, W, H);
    ps.forEach(p => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      p.circle ? (ctx.beginPath(), ctx.arc(0, 0, p.r / 2, 0, 7), ctx.fill()) : ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
    if (++f < 240) id = requestAnimationFrame(draw); else ctx.clearRect(0, 0, W, H); };
  draw(); return () => cancelAnimationFrame(id);
}
export default function Success() {
  const id = useSearchParams().get("id"); const cv = useRef(null);
  const { orders } = useStore(); const o = orders.find(x => x.id === id);
  useEffect(() => { if (!matchMedia("(prefers-reduced-motion: reduce)").matches) return confetti(cv.current); }, []);
  return (
    <main className="wrap success">
      <canvas ref={cv} className="confetti" />
      <svg className="tick" viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" /><path d="M36 62l16 16 32-34" /></svg>
      <h1 className="mega sm">Order placed!</h1>
      <p className="lead">Thank you for shopping with us. Your order <b>{id}</b> is confirmed and will be on its way soon.</p>
      {o && o.address && <div className="panel" style={{ textAlign: "left", width: "min(560px,100%)", marginTop: 8 }}>
        {o.items.map(x => <div key={x.key} className="cart-row" style={{ marginBottom: 10 }}><img src={x.img} alt="" style={{ filter: x.filter }} /><div style={{ flex: 1 }}><b>{x.name}</b><div className="muted small">Qty {x.qty}</div></div><b>{inr(x.price * x.qty)}</b></div>)}
        <div className="sum-rows"><span>Paid with</span><span>{o.payment?.label}</span><span>Delivery</span><span>{o.delivery?.label} · {o.delivery?.eta}</span><span>Deliver to</span><span style={{ textAlign: "right" }}>{o.address.name}, {fmtAddress(o.address)}</span><b>Total</b><b>{inr(o.pay)}</b></div>
        <p className="muted small" style={{ marginTop: 12 }}>{o.remote ? `You can earn Bloom points on this order once it is delivered.` : `You earned ${pointsEarned(o.pay)} Bloom points on this order.`}</p>
      </div>}
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}><Link href={`/account/orders/${id}`} className="btn btn-dark">Track order</Link><Link href="/shop" className="btn btn-outline">Continue shopping</Link></div>
    </main>
  );
}
