// Order lifecycle. Orders placed while the shop is connected to bloom-backend ("remote" orders, with o.srv)
// follow the real status set by staff in Supervision. Offline demo orders still advance on a timer.
import { inr, getProduct } from "@/lib/products";

export const FLOW = [
  { k: "placed", label: "Order placed", icon: "check" },
  { k: "payment", label: "Payment verified", icon: "card" },
  { k: "confirmed", label: "Confirmed", icon: "check" },
  { k: "packed", label: "Packed", icon: "box" },
  { k: "shipped", label: "Shipped", icon: "truck" },
  { k: "transit", label: "In transit", icon: "truck" },
  { k: "ofd", label: "Out for delivery", icon: "pin" },
  { k: "delivered", label: "Delivered", icon: "home" },
];
export const SHIPPED = 4, DELIVERED = FLOW.length - 1;
export const STAGE_MS = 30000; // demo: one stage every 30 seconds

export const RET_FLOW = {
  return: ["Return requested", "Approved", "Pickup scheduled", "Picked up", "Refund issued"],
  exchange: ["Exchange requested", "Approved", "Pickup scheduled", "Replacement shipped", "Replacement delivered"],
};
export const REASONS = {
  cancel: ["Ordered by mistake", "Found a better price", "Delivery is too slow", "Want to change address or items", "Other"],
  return: ["Damaged or defective", "Not as described", "Wrong item received", "Size or fit issue", "No longer needed"],
};

export const DELIVERY = [
  { id: "std", label: "Standard", days: [3, 5], fee: 49, freeOver: 499 },
  { id: "exp", label: "Express", days: [1, 2], fee: 99 },
  { id: "sch", label: "Scheduled (pick a day)", days: [2, 7], fee: 29 },
];
/* Checkout rules; overwritten from the backend settings when connected (lib/data/live.js). */
export const CHECKOUT = { codEnabled: true, codFee: 49, codMax: 10000, returnDays: 30, pointsEnabled: true, pointsPer100: 5, maxPointsPct: 50, gstEnabled: true, taxRate: 18 };
/* Points earned when an order is delivered: the same rule as the API (whole ₹100s × points per ₹100). */
export const pointsEarned = pay => (CHECKOUT.pointsEnabled ? Math.floor(pay / 100) * CHECKOUT.pointsPer100 : 0);

/* Backend status → step on the 8-step customer timeline / 5-step return timeline. */
const SRV_STAGE = { placed: 0, payment_verified: 1, confirmed: 2, inventory_reserved: 3, picking: 3, packing: 3, ready_to_ship: 3, shipped: 4, in_transit: 5, out_for_delivery: 6, delivered: 7, payment_reconciled: 7, returned: 7 };
const SRV_RET = { requested: 0, approved: 1, pickup_scheduled: 2, picked_up: 3, received: 3, qc_passed: 3, qc_failed: 3, refunded: 4, replacement_shipped: 4, closed: 4 };
const SRV_REFUND = { pending: "Initiated", processing: "Processing", completed: "Refunded", failed: "Failed" };

/* Turns a backend order (POST /api/store/orders/:no/lookup) into fields on the local order record. */
export function fromServer(o, s) {
  const patch = { srv: s, pay: s.total, paymentStatus: s.paymentStatus === "paid" || s.paymentStatus === "reconciled" ? "Paid" : s.paymentStatus === "pending" ? (o.payment?.method === "cod" ? "Pending (COD)" : "Pending") : s.paymentStatus.replace(/_/g, " ").replace(/^./, c => c.toUpperCase()) };
  if (s.status === "cancelled" || s.status === "failed") {
    const before = [...s.events].reverse().find(e => SRV_STAGE[e.status] != null);
    patch.cancelledAt = s.events.findLast?.(e => e.status === s.status)?.at ?? o.cancelledAt ?? Date.now();
    patch.cancelStage = before ? SRV_STAGE[before.status] : 0;
    patch.cancelReason = s.cancelReason || (s.status === "failed" ? "Payment failed" : "Cancelled by the store");
  }
  const r = s.returns?.[0];
  if (r) patch.ret = { items: o.items.map(x => x.key), method: null, ...(o.ret || {}), type: r.type, at: r.at, amount: r.amount, number: r.number, srvStatus: r.status, note: r.note };
  return patch;
}

export const PAYMENTS = [
  { id: "card", label: "Credit / debit card", icon: "card" },
  { id: "upi", label: "UPI", icon: "check" },
  { id: "net", label: "Net banking", icon: "lock" },
  { id: "wallet", label: "Wallet", icon: "bag" },
  { id: "cod", label: "Cash on delivery", icon: "home", fee: 49, max: 10000 },
];

const steps = (o, now) => Math.floor((now - o.at) / STAGE_MS) + (o.boost || 0);
export function stageIndex(o, now = Date.now()) {
  if (o.cancelledAt) return o.cancelStage ?? 0;
  if (o.srv) return SRV_STAGE[o.srv.status] ?? 0;
  if (o.boost == null) return Math.min(DELIVERED, Math.floor((now - o.at) / 45000)); // pre-Bloom orders
  return Math.max(0, Math.min(DELIVERED, steps(o, now)));
}
export function retIndex(o, now = Date.now()) {
  if (!o.ret) return -1;
  if (o.ret.srvStatus) return SRV_RET[o.ret.srvStatus] ?? 0;
  return Math.max(0, Math.min(4, Math.floor((now - o.ret.at) / STAGE_MS) + (o.ret.boost || 0)));
}
export function statusOf(o, now = Date.now()) {
  if (o.cancelledAt) return { label: "Cancelled", tone: "bad" };
  if (o.ret?.srvStatus === "rejected") return { label: `${o.ret.type === "exchange" ? "Exchange" : "Return"} declined`, tone: "bad" };
  if (o.ret) { const i = retIndex(o, now); return { label: RET_FLOW[o.ret.type][i], tone: i === 4 ? "ok" : "warn" }; }
  const i = stageIndex(o, now);
  return { label: FLOW[i].label, tone: i === DELIVERED ? "ok" : "info" };
}
export const deliveredAt = o => o.srv ? (o.srv.events.find(e => e.status === "delivered")?.at ?? o.at) : Math.max(o.at, o.at + (DELIVERED - (o.boost || 0)) * STAGE_MS);
export const canCancel = (o, now = Date.now()) => !o.cancelledAt && !o.ret && stageIndex(o, now) < SHIPPED;
export const canReturn = (o, now = Date.now()) => !o.cancelledAt && !o.ret && stageIndex(o, now) === DELIVERED;

/* Event list for the timeline, with a time for each stage reached. */
export function timeline(o, now = Date.now()) {
  const idx = stageIndex(o, now), b = o.boost || 0;
  const srvAt = i => o.srv.events.find(e => (SRV_STAGE[e.status] ?? -1) >= i)?.at ?? o.at;
  const ev = FLOW.map((s, i) => ({ ...s, done: i <= idx, cur: i === idx && !o.cancelledAt, at: i > idx ? null : o.srv ? srvAt(i) : Math.max(o.at, Math.min(now, o.at + (i - b) * STAGE_MS)) }));
  if (o.cancelledAt) ev.splice(idx + 1, ev.length, { k: "cancelled", label: "Cancelled", icon: "close", done: true, cur: true, at: o.cancelledAt });
  return ev;
}

/* Refund records derived from orders: prepaid cancellations and completed returns. */
export function refundsOf(orders, now = Date.now()) {
  const out = [];
  for (const o of orders) {
    if (o.srv) { // real refunds recorded in Supervision
      for (const r of o.srv.refunds || []) out.push({ id: r.number, order: o.id, amount: r.amount, reason: o.ret?.reason || o.cancelReason || "Refund", method: o.payment?.method === "cod" ? "Bank transfer" : o.payment?.label, status: SRV_REFUND[r.status] || r.status, at: r.at });
      continue;
    }
    const prepaid = o.payment?.method && o.payment.method !== "cod";
    if (o.cancelledAt && prepaid) {
      const done = now - o.cancelledAt > 2 * STAGE_MS;
      out.push({ id: "RF-" + o.id, order: o.id, amount: o.pay, reason: "Order cancelled", method: o.payment.label, status: done ? "Refunded" : "Initiated", at: o.cancelledAt });
    }
    if (o.ret?.type === "return") {
      const i = retIndex(o, now);
      out.push({ id: "RF-" + o.id, order: o.id, amount: o.ret.amount, reason: o.ret.reason, method: o.payment?.method === "cod" ? "Bloom points / bank transfer" : o.payment?.label, status: i === 4 ? "Refunded" : i >= 3 ? "Processing" : "Awaiting pickup", at: o.ret.at });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

/* Automatic discount rules from Supervision › Marketing › Discount rules (filled in by lib/data/live.js).
   Same maths as the backend (bloom-backend/src/modules/store/content.ts), which has the final say at checkout. */
export const RULES = [];
const ruleOff = (r, amount, units = 1) => (r.type === "pct" ? Math.round(amount * Math.min(100, r.value) / 100) : Math.min(amount, r.value * units));
export function autoDiscount(items, rules = RULES) {
  if (!rules.length) return { amount: 0, rules: [] };
  const used = new Map(); const add = (r, v) => { if (v > 0) used.set(r.name, (used.get(r.name) || 0) + v); return v; };
  let total = 0;
  for (const x of items) {
    const p = getProduct(x.id); if (!p) continue;
    const cats = p.catSlugs || [p.catSlug], amount = x.price * x.qty;
    let best = null;
    for (const r of rules) {
      let v = 0;
      if ((r.kind === "category" && cats.includes(r.target)) || (r.kind === "brand" && p.brandSlug === r.target)) v = ruleOff(r, amount, x.qty);
      if (r.kind === "bogo" && (!r.target || cats.includes(r.target) || p.brandSlug === r.target || String(p.id) === r.target)) { const pairs = Math.floor(x.qty / 2); v = ruleOff(r, x.price * pairs, pairs); }
      if (v > 0 && (!best || v > best[1])) best = [r, v];
    }
    if (best) total += add(best[0], best[1]);
  }
  const subtotal = items.reduce((a, x) => a + x.qty * x.price, 0);
  const cart = rules.filter(r => r.kind === "cart-value" && subtotal >= (Number(r.target) || 0)).map(r => [r, ruleOff(r, subtotal)]).sort((a, b) => b[1] - a[1])[0];
  if (cart) total += add(cart[0], cart[1]);
  return { amount: Math.min(total, subtotal), rules: [...used].map(([name, amount]) => ({ name, amount })) };
}

/* delivery: an option object (from deliveryOptions) or an id from DELIVERY */
export function priceOrder({ items, delivery = DELIVERY[0]?.id, payment, coupon, points = 0 }) {
  const subtotal = items.reduce((a, x) => a + x.qty * x.price, 0);
  const d = (delivery && typeof delivery === "object" ? delivery : DELIVERY.find(x => x.id === delivery)) || DELIVERY[0];
  let ship = !d ? 0 : d.freeOver != null && subtotal >= d.freeOver ? 0 : d.fee; // same rule as the backend
  const auto = autoDiscount(items);
  let discount = 0;
  if (coupon) {
    if (coupon.type === "pct") discount = Math.min(coupon.max || Infinity, Math.round(subtotal * coupon.value / 100));
    if (coupon.type === "flat") discount = coupon.value;
    if (coupon.type === "ship") ship = 0;
  }
  discount = Math.max(0, Math.min(discount, subtotal - auto.amount));
  const codFee = payment === "cod" ? CHECKOUT.codFee : 0;
  const pointsUsed = Math.min(points, Math.floor((subtotal - auto.amount - discount) * CHECKOUT.maxPointsPct / 100));
  const pay = Math.max(0, subtotal - auto.amount - discount - pointsUsed + ship + codFee);
  // GST included in the price, same rule as the API: each item at its own rate after its share of discounts and points, fees at the default rate
  const off = Math.min(subtotal, auto.amount + discount + pointsUsed);
  const incl = (g, rate) => g - g / (1 + rate / 100);
  const tax = !CHECKOUT.gstEnabled ? 0 : Math.round(items.reduce((a, x) => a + incl(x.qty * x.price * (subtotal ? 1 - off / subtotal : 0), getProduct(x.id)?.taxRate ?? CHECKOUT.taxRate), 0) + incl(ship + codFee, CHECKOUT.taxRate));
  return { subtotal, auto: auto.amount, autoRules: auto.rules, discount, ship, codFee, pointsUsed, pay, tax, earn: pointsEarned(pay) };
}

export const couponError = (c, subtotal) => !c ? "That code isn't valid." : subtotal < c.min ? `Add items worth ${inr(c.min - subtotal)} more to use ${c.code}.` : null;
export const fmtDate = (t, time = true) => new Date(t).toLocaleString("en-IN", time ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
