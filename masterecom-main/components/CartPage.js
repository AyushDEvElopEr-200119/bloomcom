"use client";
import { useEffect, useState , Fragment } from "react";
import Link from "next/link";
import { useStore } from "./Store";
import Icon from "./Icon";
import { PageHead, Empty } from "./ui";
import { Carousel } from "./Marketing";
import { inr, getProduct } from "@/lib/products";
import { getCoupon, recommended } from "@/lib/services/catalog";
import { priceOrder, couponError } from "@/lib/services/orders";

/* Coupon chosen in the cart carries into checkout for this browser session. */
export const savedCoupon = () => { try { return sessionStorage.getItem("bloom:coupon") || ""; } catch { return ""; } };
export function CouponBox({ subtotal, code, setCode }) {
  const [v, setV] = useState(code || ""); const [err, setErr] = useState("");
  const apply = e => { e.preventDefault(); const c = getCoupon(v); const bad = couponError(c, subtotal); if (bad) return setErr(bad); setErr(""); setCode(c.code); sessionStorage.setItem("bloom:coupon", c.code); };
  if (code) return <div className="row between"><span><Icon name="check" size={14} /> <b>{code}</b> applied</span><button className="link-btn" onClick={() => { setCode(""); setV(""); sessionStorage.removeItem("bloom:coupon"); }}>Remove</button></div>;
  return <form onSubmit={apply}><div className="coupon-in"><input value={v} onChange={e => { setV(e.target.value); setErr(""); }} placeholder="Coupon code" aria-label="Coupon code" /><button className="btn btn-outline sm">Apply</button></div>
    {err && <p className="small" role="alert" style={{ color: "#d42b2b", marginTop: 6 }}>{err}</p>}
    <p className="muted small" style={{ marginTop: 6 }}>Try BLOOM20, FLAT300 or FREESHIP · <Link href="/account/coupons" className="link-btn">All offers</Link></p></form>;
}

export default function CartPage() {
  const { items, setQty, total, toggleWish, wish, ready, favCat, recent } = useStore();
  const [code, setCode] = useState("");
  useEffect(() => setCode(savedCoupon()), []);
  const c = getCoupon(code); const valid = c && !couponError(c, total);
  const pr = priceOrder({ items, coupon: valid ? c : null });
  const later = x => { if (!wish.includes(x.id)) toggleWish(x.id); setQty(x.key, 0); };
  if (!ready) return <main className="wrap page" />;
  return (
    <main className="wrap page">
      <PageHead eyebrow="BAG" title="Your bag" sub={items.length ? `${items.reduce((a, x) => a + x.qty, 0)} items` : null} crumbs={[["Home", "/"], ["Bag"]]} />
      {!items.length ? <Empty title="Your bag is empty" body="Add something you love, then come back to check out." action={<Link href="/shop" className="btn btn-dark">Start shopping</Link>} />
        : <div className="co-grid">
          <div>
            {items.map(x => { const p = getProduct(x.id); return (
              <div key={x.key} className="cart-page-row">
                <Link href={`/product/${x.id}`}><img src={x.img} alt="" style={{ filter: x.filter }} /></Link>
                <div><Link href={`/product/${x.id}`}><b>{x.name}</b></Link><div className="muted small">{[p?.brand, x.color, x.size].filter(Boolean).join(" · ")}</div>
                  <div className="row" style={{ marginTop: 10 }}>
                    <div className="qty"><button onClick={() => setQty(x.key, x.qty - 1)} aria-label="Less"><Icon name="minus" size={14} /></button><span>{x.qty}</span><button onClick={() => setQty(x.key, x.qty + 1)} disabled={p && x.qty >= p.stock} aria-label="More"><Icon name="plus" size={14} /></button></div>
                    <button className="link-btn small" onClick={() => later(x)}>Save for later</button>
                    <button className="link-btn small" style={{ color: "var(--muted)" }} onClick={() => setQty(x.key, 0)}>Remove</button>
                  </div>
                  {p && p.stock < 10 && <p className="small" style={{ color: "#9a5b00", marginTop: 6 }}>Only {p.stock} left in stock</p>}
                </div>
                <b>{inr(x.price * x.qty)}</b>
              </div>); })}
          </div>
          <aside className="co-summary">
            <h3>Order summary</h3>
            <CouponBox subtotal={total} code={valid ? code : ""} setCode={setCode} />
            <div className="sum-rows"><span>Subtotal</span><span>{inr(pr.subtotal)}</span>
              {pr.autoRules?.map(r => <Fragment key={r.name}><span>{r.name}</span><span className="off">−{inr(r.amount)}</span></Fragment>)}
              {pr.discount > 0 && <><span>Coupon ({code})</span><span className="off">−{inr(pr.discount)}</span></>}
              <span>Delivery</span><span>{pr.ship ? inr(pr.ship) : "Free"}</span><b>Total</b><b>{inr(pr.pay)}</b></div>
            {pr.ship > 0 && <p className="muted small">Add {inr(499 - pr.subtotal)} more for free delivery.</p>}
            <Link href="/checkout" className="btn btn-dark full" style={{ marginTop: 0 }}>Checkout · {inr(pr.pay)}</Link>
            <p className="muted small"><Icon name="lock" size={14} /> Secure checkout · Easy 30-day returns</p>
          </aside>
        </div>}
      <Carousel eyebrow="YOU MAY ALSO LIKE" title="Recommended for you" list={recommended(favCat, [...recent, ...items.map(x => x.id)])} />
    </main>
  );
}
