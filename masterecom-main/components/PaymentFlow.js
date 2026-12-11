"use client";
/* Payment processing → success or failure. Nothing is charged (payments are simulated).
   Connected to bloom-backend: the order is created there (prices and stock re-checked) and appears in Supervision.
   Offline: the order is created in this browser only, as before. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "./Store";
import Icon from "./Icon";
import { inr, getProduct } from "@/lib/products";
import { account, points, notifications } from "@/lib/services/account";
import { live, storeApi } from "@/lib/data/live";
import { fromServer } from "@/lib/services/orders";

/* the backend variant (colour + size) for a bag line, when the catalogue came from the backend */
const variantOf = x => getProduct(x.id)?.variants?.find(v => (v.color ?? "Original") === (x.color ?? "Original") && (v.size ?? null) === (x.size ?? null))?.id;

export function Processing() {
  const { placeOrder, items, ready } = useStore();
  const router = useRouter();
  const [msg, setMsg] = useState("Contacting your bank…");
  useEffect(() => {
    if (!ready) return;
    const p = JSON.parse(sessionStorage.getItem("bloom:pending") || "null");
    const placed = sessionStorage.getItem("bloom:placed"); // this screen can re-mount while navigating to success
    if (!p) { router.replace(placed ? `/checkout/success?id=${placed}` : "/cart"); return; }
    if (!items.length) { router.replace("/cart"); return; }
    const cod = p.payment.method === "cod";
    setMsg(cod ? "Confirming your order…" : p.payment.method === "upi" ? "Waiting for approval in your UPI app…" : "Contacting your bank…");
    const t1 = setTimeout(() => setMsg(cod ? "Reserving your items…" : "Verifying payment…"), 1300);
    let gone = false;
    const fail = reason => router.replace(`/checkout/failure?reason=${encodeURIComponent(reason)}&amount=${p.pay}`);
    const t2 = setTimeout(async () => {
      if (p.simulateFail) return fail("Your bank declined the payment.");
      const { simulateFail, ...info } = p;
      let o;
      if (live.on && p.email) {
        const a = p.address;
        let srv;
        try {
          srv = await storeApi("/orders", {
            items: items.map(x => ({ productId: Number(x.id), variantId: variantOf(x), color: x.color || null, size: x.size || null, qty: x.qty })),
            delivery: p.delivery.id, deliveryLabel: p.delivery.label, payment: p.payment.method, coupon: p.coupon || null, points: p.pointsUsed || 0,
            customer: { name: a.name, email: p.email, phone: a.phone }, address: { name: a.name, phone: a.phone, line: a.line, city: a.city, state: a.state, pin: a.pin, label: a.label },
          });
        } catch (e) { if (!gone) fail(e.message); return; }
        sessionStorage.removeItem("bloom:pending"); sessionStorage.removeItem("bloom:coupon");
        const base = { ...info, id: srv.number, at: srv.placedAt, remote: { email: p.email }, subtotal: srv.subtotal, discount: srv.discount, ship: srv.shippingFee, codFee: srv.codFee, pointsUsed: srv.pointsUsed ?? 0, pay: srv.total, tax: srv.tax };
        o = placeOrder({ ...base, ...fromServer({ ...base, items }, srv) });
        if (srv.pointsUsed) account.pull().catch(() => {}); // new points balance
      } else {
        sessionStorage.removeItem("bloom:pending"); sessionStorage.removeItem("bloom:coupon");
        o = placeOrder({ ...info, paymentStatus: cod ? "Pending (COD)" : "Paid" });
        if (p.pointsUsed) points.add(`Redeemed on order ${o.id}`, -p.pointsUsed);
        points.add(`Earned on order ${o.id}`, Math.floor(p.pay / 20));
      }
      notifications.push(`Order ${o.id} confirmed`, `We've received your order of ${inr(o.pay ?? p.pay)}. We'll let you know when it ships.`, `/account/orders/${o.id}`);
      sessionStorage.setItem("bloom:placed", o.id);
      router.replace(`/checkout/success?id=${o.id}`);
    }, 2600);
    return () => { gone = true; clearTimeout(t1); clearTimeout(t2); };
  }, [ready]); // eslint-disable-line -- timers are cleared on unmount, so a re-run never places a second order
  return (
    <main className="wrap proc" aria-live="polite">
      <div className="proc-ring" />
      <h1 className="mega sm">Processing payment</h1>
      <p className="muted">{msg}</p>
      <p className="muted small">Please don't close or refresh this page.</p>
    </main>
  );
}

export function Failure() {
  const sp = useSearchParams();
  const reason = sp.get("reason") || "The payment couldn't be completed.", amount = sp.get("amount");
  return (
    <main className="wrap proc">
      <div className="fail-x"><Icon name="close" size={48} /></div>
      <h1 className="mega sm">Payment failed</h1>
      <p className="lead" style={{ margin: "0 auto" }}>{reason} {amount && <>No money was taken for this {inr(+amount)} order.</>} Your bag is saved, so you can try again.</p>
      <div className="btn-row" style={{ justifyContent: "center" }}>
        <Link href="/checkout" className="btn btn-dark">Try again</Link>
        <Link href="/cart" className="btn btn-outline">Back to bag</Link>
      </div>
      <p className="muted small">Need help? <Link href="/contact" className="link-btn">Contact support</Link></p>
    </main>
  );
}
