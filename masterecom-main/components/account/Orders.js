"use client";
/* Customer order screens: list, details (+ invoice), tracking, cancel, return and exchange. */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { useStore } from "../Store";
import Icon from "../Icon";
import { fmtAddress } from "../AddressForm";
import { PageHead, Pill, Empty, Modal, ConfirmDialog, Pagination, usePaged, useNow, useForm, Select, Textarea, OptionCard } from "../ui";
import { inr, getProduct } from "@/lib/products";
import { brand } from "@/lib/brand";
import { storeApi } from "@/lib/data/live";
import { FLOW, RET_FLOW, REASONS, DELIVERED, fromServer, stageIndex, retIndex, statusOf, timeline, canCancel, canReturn, deliveredAt, fmtDate } from "@/lib/services/orders";
import { notifications, points } from "@/lib/services/account";

export const OrderImgs = ({ o }) => <div className="order-imgs">{o.items.slice(0, 4).map((x, i) => <img key={x.key || i} src={x.img} alt="" style={{ filter: x.filter }} />)}</div>;
const total = o => o.pay ?? o.total;
const useOrder = id => { const { orders } = useStore(); return orders.find(o => o.id === id); };
const NotFound = () => <Empty art="lost" title="Order not found" body="It may have been placed in another browser. Demo orders are stored on this device." action={<Link href="/account/orders" className="btn btn-dark">My orders</Link>} />;

export function OrderRow({ o, now }) {
  const st = statusOf(o, now);
  return (
    <Link href={`/account/orders/${o.id}`} className="o-row">
      <OrderImgs o={o} />
      <div><b>Order {o.id}</b><p className="muted small">{fmtDate(o.at)} · {o.items.reduce((a, x) => a + x.qty, 0)} items · {inr(total(o))}</p></div>
      <Pill tone={st.tone}>{st.label}</Pill>
    </Link>
  );
}

const FILTERS = [["all", "All"], ["active", "In progress"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["returns", "Returns"]];
export function OrderList() {
  const { orders } = useStore(); const now = useNow(5000);
  const [q, setQ] = useState(""); const [f, setF] = useState("all"); const [sort, setSort] = useState("new");
  const list = useMemo(() => orders.filter(o => {
    const i = stageIndex(o, now);
    const okF = f === "all" || (f === "active" && !o.cancelledAt && !o.ret && i < DELIVERED) || (f === "delivered" && !o.cancelledAt && !o.ret && i === DELIVERED) || (f === "cancelled" && o.cancelledAt) || (f === "returns" && o.ret);
    return okF && (!q || (o.id + o.items.map(x => x.name).join(" ")).toLowerCase().includes(q.toLowerCase()));
  }).sort((a, b) => sort === "new" ? b.at - a.at : sort === "old" ? a.at - b.at : total(b) - total(a)), [orders, q, f, sort, now]);
  const pg = usePaged(list, 8, [q, f, sort]);
  return (<>
    <PageHead eyebrow="ORDERS" title="My orders" sub="Track, cancel, return or exchange your orders." />
    <div className="toolbar">
      <label className="search-in"><Icon name="search" size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by order ID or product" aria-label="Search orders" /></label>
      <select className="sel" value={f} onChange={e => setF(e.target.value)} aria-label="Filter by status">{FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <select className="sel" value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort orders"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="amt">Highest amount</option></select>
    </div>
    {!orders.length ? <Empty title="No orders yet" body="When you place an order, you can track it here." action={<Link href="/shop" className="btn btn-dark">Start shopping</Link>} />
      : !list.length ? <Empty art="lost" title="No matching orders" body="Try a different search or filter." action={<button className="btn btn-dark" onClick={() => { setQ(""); setF("all"); }}>Clear filters</button>} />
        : <>{pg.slice.map(o => <OrderRow key={o.id} o={o} now={now} />)}<Pagination {...pg} /></>}
  </>);
}

export function Stepper({ o, now }) {
  const ev = timeline(o, now); const idx = stageIndex(o, now);
  const prog = o.cancelledAt || o.srv ? idx / (FLOW.length - 1) : Math.min(1, ((now - o.at) / 30000 + (o.boost || 0)) / (FLOW.length - 1));
  return (
    <div className="timeline t8">
      <div className="tl-line"><i style={{ width: `${prog * 100}%` }} /></div>
      {FLOW.map((s, i) => <div key={s.k} className={`tl-step ${ev[i]?.done && ev[i].k === s.k ? "done" : ""} ${i === idx && !o.cancelledAt ? "cur" : ""}`}><span><Icon name={s.icon} size={18} /></span><b>{s.label}</b></div>)}
    </div>
  );
}
export function VTimeline({ o, now }) {
  const ev = timeline(o, now);
  const retEv = o.ret ? RET_FLOW[o.ret.type].map((label, i) => ({ label, done: i <= retIndex(o, now), cur: i === retIndex(o, now), icon: "return" })) : [];
  return <ol className="vtl">{[...ev, ...retEv].map((e, i) => <li key={i} className={`${e.done ? "done" : ""} ${e.cur ? "cur" : ""} ${e.k === "cancelled" ? "bad" : ""}`}>
    <span className="dot"><Icon name={e.icon} size={16} /></span><div><b>{e.label}</b><small>{e.at ? fmtDate(e.at) : e.done ? "Done" : "Pending"}</small></div></li>)}</ol>;
}

export function Invoice({ o }) {
  const sub = o.subtotal ?? o.total;
  return (
    <div className="invoice">
      <div className="inv-head"><div><b style={{ fontSize: 22 }}>{brand.name}</b><p>{brand.address}<br />GSTIN 29ABCDE1234F1Z5 (demo)</p></div>
        <div style={{ textAlign: "right" }}><b>TAX INVOICE</b><p>Invoice INV-{o.id}<br />Order {o.id}<br />{fmtDate(o.at, false)}</p></div></div>
      {o.address && <p style={{ marginTop: 16 }}><b>Bill to</b><br />{o.address.name}<br />{fmtAddress(o.address)}<br />{o.address.phone}</p>}
      <table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>{o.items.map(x => <tr key={x.key}><td>{x.name}{x.size ? ` (${x.size})` : ""}</td><td>{x.qty}</td><td>{inr(x.price)}</td><td>{inr(x.price * x.qty)}</td></tr>)}</tbody></table>
      <table><tbody>
        <tr><td>Subtotal</td><td>{inr(sub)}</td></tr>
        {o.discount > 0 && <tr><td>Discount {o.coupon && `(${o.coupon})`}</td><td>−{inr(o.discount)}</td></tr>}
        {o.pointsUsed > 0 && <tr><td>Bloom points</td><td>−{inr(o.pointsUsed)}</td></tr>}
        <tr><td>Delivery</td><td>{o.ship ? inr(o.ship) : "Free"}</td></tr>
        {o.codFee > 0 && <tr><td>COD fee</td><td>{inr(o.codFee)}</td></tr>}
        <tr><td>Includes GST</td><td>{inr(o.tax ?? Math.round(total(o) - total(o) / 1.18))}</td></tr>
        <tr><td><b>Total</b></td><td><b>{inr(total(o))}</b></td></tr>
      </tbody></table>
      <p style={{ fontSize: 12, color: "#6b6865" }}>Demo invoice generated in the browser. Not a valid tax document.</p>
    </div>
  );
}

export function OrderDetail({ id }) {
  const o = useOrder(id); const now = useNow(1000); const { updateOrder, notify, add } = useStore();
  const [inv, setInv] = useState(false);
  if (!o) return <NotFound />;
  const st = statusOf(o, now); const idx = stageIndex(o, now);
  const advance = () => o.ret ? updateOrder(o.id, x => ({ ret: { ...x.ret, boost: (x.ret.boost || 0) + 1 } })) : updateOrder(o.id, x => ({ boost: (x.boost || 0) + 1 }));
  const buyAgain = () => o.items.forEach(x => { const p = getProduct(x.id); if (p) add(p, { color: x.color, size: x.size, filter: x.filter }); });
  return (<>
    <PageHead eyebrow={`ORDER ${o.id}`} title={st.label} crumbs={[["Account", "/account"], ["Orders", "/account/orders"], [o.id]]}
      sub={<>Placed {fmtDate(o.at)}{o.delivery?.eta && !o.cancelledAt && idx < DELIVERED ? <> · Arrives {o.delivery.eta}</> : null}</>}
      actions={<>
        <Link href={`/account/orders/${o.id}/track`} className="btn btn-dark sm"><Icon name="truck" size={14} /> Track</Link>
        <button className="btn btn-outline sm" onClick={() => setInv(true)}>Invoice</button>
        {canCancel(o, now) && <Link href={`/account/orders/${o.id}/cancel`} className="btn btn-outline sm">Cancel order</Link>}
        {canReturn(o, now) && <><Link href={`/account/orders/${o.id}/return`} className="btn btn-outline sm">Return</Link><Link href={`/account/orders/${o.id}/exchange`} className="btn btn-outline sm">Exchange</Link></>}
      </>} />
    {!o.cancelledAt && <div className="panel"><Stepper o={o} now={now} /></div>}
    {o.cancelledAt && <div className="panel"><Pill tone="bad">Cancelled</Pill><p style={{ marginTop: 10 }}>Cancelled on {fmtDate(o.cancelledAt)} · Reason: {o.cancelReason}</p>{o.payment?.method !== "cod" && <p className="muted small">Refund of {inr(total(o))} to {o.payment?.label}. <Link href="/account/refunds" className="link-btn">Refund status</Link></p>}</div>}
    {o.ret && <div className="panel"><Pill tone={retIndex(o, now) === 4 ? "ok" : "warn"}>{RET_FLOW[o.ret.type][retIndex(o, now)]}</Pill><p style={{ marginTop: 10 }}>{o.ret.type === "return" ? "Return" : "Exchange"} requested {fmtDate(o.ret.at)} · {o.ret.reason}</p>{o.ret.type === "return" && <p className="muted small">Refund of {inr(o.ret.amount)} · <Link href="/account/refunds" className="link-btn">Refund status</Link></p>}</div>}
    <div className="grid-2" style={{ marginTop: 20 }}>
      <div className="panel"><h3>Items</h3>
        {o.items.map(x => <div key={x.key} className="cart-row" style={{ marginBottom: 14 }}><Link href={`/product/${x.id}`}><img src={x.img} alt="" style={{ filter: x.filter }} /></Link>
          <div style={{ flex: 1 }}><Link href={`/product/${x.id}`}><b>{x.name}</b></Link><div className="muted small">{[x.color, x.size, `Qty ${x.qty}`].filter(Boolean).join(" · ")}</div>
            {idx === DELIVERED && !o.cancelledAt && <Link href={`/account/reviews?order=${o.id}&pid=${x.id}`} className="link-btn small">Write a review</Link>}</div><b>{inr(x.price * x.qty)}</b></div>)}
        <button className="btn btn-outline sm" onClick={buyAgain}>Buy again</button>
      </div>
      <div className="stack" style={{ gap: 20 }}>
        <div className="panel"><h3>Payment</h3><div className="sum-rows" style={{ borderTop: 0, paddingTop: 0 }}>
          <span>Subtotal</span><span>{inr(o.subtotal ?? o.total)}</span>
          {o.discount > 0 && <><span>{o.coupon ? `Discounts (incl. coupon ${o.coupon})` : "Discounts"}</span><span className="off">−{inr(o.discount)}</span></>}
          {o.pointsUsed > 0 && <><span>Bloom points</span><span className="off">−{inr(o.pointsUsed)}</span></>}
          {o.ship != null && <><span>Delivery</span><span>{o.ship ? inr(o.ship) : "Free"}</span></>}
          {o.codFee > 0 && <><span>COD fee</span><span>{inr(o.codFee)}</span></>}
          <b>Total</b><b>{inr(total(o))}</b></div>
          <p className="muted small" style={{ marginTop: 10 }}>{o.payment?.label || (o.last4 ? `Card •••• ${o.last4}` : "")} · {o.paymentStatus || "Paid"}</p></div>
        {o.address && <div className="panel"><h3>Delivery</h3><p><b>{o.address.name}</b> · {o.address.phone}</p><p className="muted">{fmtAddress(o.address)}</p><p className="muted small" style={{ marginTop: 6 }}>{o.delivery?.label} delivery</p></div>}
        <div className="panel"><h3>Need help?</h3><div className="btn-row"><Link href={`/account/support?order=${o.id}`} className="btn btn-outline sm">Raise a ticket</Link><Link href="/faq" className="btn btn-outline sm">FAQ</Link></div></div>
      </div>
    </div>
    {!o.srv && !o.cancelledAt && (idx < DELIVERED || (o.ret && retIndex(o, now) < 4)) && <div className="demo-note" style={{ marginTop: 20 }}><Icon name="play" size={16} /><span><b>Demo:</b> statuses advance every 30 seconds. <button className="link-btn" onClick={() => { advance(); notify("Moved to the next stage"); }}>Skip to next stage</button></span></div>}
    <Modal open={inv} onClose={() => setInv(false)} title="Invoice" wide footer={<button className="btn btn-dark sm" onClick={() => print()}>Print / save PDF</button>}><Invoice o={o} /></Modal>
  </>);
}

export function TrackOrder({ id }) {
  const o = useOrder(id); const now = useNow(1000);
  if (!o) return <NotFound />;
  const idx = stageIndex(o, now); const shipped = idx >= 4 && !o.cancelledAt;
  return (<>
    <PageHead eyebrow="TRACKING" title={statusOf(o, now).label} crumbs={[["Account", "/account"], ["Orders", "/account/orders"], [o.id, `/account/orders/${o.id}`], ["Track"]]}
      sub={o.cancelledAt ? "This order was cancelled." : idx === DELIVERED ? `Delivered ${fmtDate(deliveredAt(o))}` : `Expected ${o.delivery?.eta || "soon"}`} />
    <div className="grid-2">
      <div className="panel"><h3>Journey</h3><VTimeline o={o} now={now} /></div>
      <div className="stack" style={{ gap: 20 }}>
        <div className="panel"><h3>Shipment</h3>{shipped ? <div className="sum-rows" style={{ borderTop: 0, paddingTop: 0 }}><span>Courier</span><span>BlueDart (demo)</span><span>Tracking no.</span><span>AWB{o.id.replace(/\D/g, "")}</span><span>Last scan</span><span>{["", "", "", "", "Bengaluru hub", "In transit to your city", "Local delivery centre", "Delivered"][idx]}</span></div> : <p className="muted">Tracking details appear once your order ships.</p>}</div>
        <div className="panel"><h3>Delivering to</h3>{o.address ? <><p><b>{o.address.name}</b></p><p className="muted">{fmtAddress(o.address)}</p></> : <p className="muted">—</p>}</div>
        <Link href={`/account/orders/${o.id}`} className="btn btn-outline sm" style={{ alignSelf: "flex-start" }}>Order details</Link>
      </div>
    </div>
  </>);
}

export function CancelOrder({ id }) {
  const o = useOrder(id); const router = useRouter(); const now = useNow(5000); const { updateOrder, notify } = useStore();
  const { errors, bind, submit, values } = useForm(z.object({ reason: z.string().min(1, "Choose a reason."), note: z.string().max(300).optional() }), { reason: "", note: "" });
  const [confirm, setConfirm] = useState(false);
  if (!o) return <NotFound />;
  if (!canCancel(o, now)) return <><PageHead title="Can't cancel this order" crumbs={[["Orders", "/account/orders"], [o.id, `/account/orders/${o.id}`], ["Cancel"]]} sub={o.cancelledAt ? "It's already cancelled." : "It has already shipped. You can return it once it's delivered."} /><Link href={`/account/orders/${o.id}`} className="btn btn-dark">Back to order</Link></>;
  const prepaid = o.payment?.method && o.payment.method !== "cod";
  const doCancel = async () => {
    const reason = values.reason + (values.note ? ` — ${values.note}` : "");
    if (o.remote) { // ask the store (Supervision) to cancel it; it refuses once the order has shipped
      try { const srv = await storeApi(`/orders/${encodeURIComponent(o.id)}/cancel`, { email: o.remote.email, reason }); updateOrder(o.id, x => ({ ...fromServer(x, srv), cancelReason: reason })); }
      catch (e) { setConfirm(false); notify(e.message); return; }
    } else {
      updateOrder(o.id, { cancelledAt: Date.now(), cancelStage: stageIndex(o), cancelReason: reason });
      if (o.pointsUsed) points.add(`Returned from cancelled order ${o.id}`, o.pointsUsed);
      points.add(`Reversed: earned on ${o.id}`, -Math.floor(total(o) / 20));
    }
    notifications.push(`Order ${o.id} cancelled`, prepaid ? `Your refund of ${inr(total(o))} has been initiated.` : "Your order has been cancelled.", `/account/orders/${o.id}`);
    notify("Order cancelled"); router.replace(`/account/orders/${o.id}`);
  };
  return (<>
    <PageHead eyebrow="CANCEL" title="Cancel order" crumbs={[["Orders", "/account/orders"], [o.id, `/account/orders/${o.id}`], ["Cancel"]]} sub={`Order ${o.id} · ${inr(total(o))}`} />
    <div className="grid-2">
      <form className="panel form" noValidate onSubmit={submit(() => setConfirm(true))}>
        <Select label="Why are you cancelling?" placeholder="Choose a reason" options={REASONS.cancel} error={errors.reason} {...bind("reason")} />
        <Textarea label="Anything else? (optional)" maxLength={300} {...bind("note")} />
        <button className="btn btn-dark">Continue</button>
      </form>
      <div className="panel"><h3>What happens next</h3><ul className="ticks"><li>The order stops before it ships.</li><li>{prepaid ? `${inr(total(o))} goes back to ${o.payment.label} in 3–7 working days.` : "Nothing to refund: this was a cash on delivery order."}</li>{o.pointsUsed > 0 && <li>{o.pointsUsed} Bloom points are returned to you.</li>}</ul><OrderImgs o={o} /></div>
    </div>
    <ConfirmDialog open={confirm} title="Cancel this order?" body={`Order ${o.id} will be cancelled. This can't be undone.`} confirm="Yes, cancel order" tone="danger" onClose={() => setConfirm(false)} onConfirm={doCancel} />
  </>);
}

export function ReturnRequest({ id, type = "return" }) {
  const o = useOrder(id); const router = useRouter(); const now = useNow(5000); const { updateOrder, notify } = useStore();
  const [sel, setSel] = useState(() => o ? o.items.map(x => x.key) : []);
  const [swap, setSwap] = useState({});
  const [method, setMethod] = useState("original");
  const { errors, bind, submit, values, setErrors } = useForm(z.object({ reason: z.string().min(1, "Choose a reason."), note: z.string().max(400).optional() }), { reason: "", note: "" });
  if (!o) return <NotFound />;
  const label = type === "return" ? "Return" : "Exchange";
  if (!canReturn(o, now)) return <><PageHead title={`${label} not available`} crumbs={[["Orders", "/account/orders"], [o.id, `/account/orders/${o.id}`], [label]]} sub={o.ret ? `A ${o.ret.type} is already in progress for this order.` : "Returns and exchanges open once the order is delivered."} /><Link href={`/account/orders/${o.id}`} className="btn btn-dark">Back to order</Link></>;
  const chosen = o.items.filter(x => sel.includes(x.key));
  const amount = chosen.reduce((a, x) => a + x.price * x.qty, 0) - Math.round((o.discount || 0) * (chosen.length / o.items.length));
  const cod = o.payment?.method === "cod";
  const [sending, setSending] = useState(false);
  const send = async d => {
    if (!chosen.length) return setErrors(e => ({ ...e, items: "Choose at least one item." }));
    let srvPatch = {};
    if (o.remote) {
      setSending(true);
      try {
        const lines = o.items.map((x, i) => sel.includes(x.key) ? i : -1).filter(i => i >= 0);
        const swapByLine = Object.fromEntries(Object.entries(swap).map(([k, v]) => [String(o.items.findIndex(x => x.key === k)), v]));
        const srv = await storeApi(`/orders/${encodeURIComponent(o.id)}/returns`, { email: o.remote.email, type, reason: d.reason + (d.note ? ` — ${d.note}` : ""), lines, refundTo: method === "points" ? "points" : cod ? "bank" : "original", swap: swapByLine });
        srvPatch = fromServer(o, srv);
      } catch (e) { setSending(false); setErrors(x => ({ ...x, items: e.message })); return; }
    }
    updateOrder(o.id, { ...srvPatch, ret: { ...(srvPatch.ret || {}), type, at: Date.now(), boost: 0, items: sel, reason: d.reason + (d.note ? ` — ${d.note}` : ""), amount, method: type === "return" ? (method === "points" ? "Bloom points" : cod ? "Bank transfer" : o.payment?.label) : null, swap, ...(srvPatch.ret ? { at: srvPatch.ret.at, amount: srvPatch.ret.amount, srvStatus: srvPatch.ret.srvStatus, number: srvPatch.ret.number } : {}) } });
    notifications.push(`${label} requested for ${o.id}`, "We'll schedule a pickup from your delivery address.", `/account/orders/${o.id}`);
    notify(`${label} requested`); router.replace(`/account/orders/${o.id}`);
  };
  return (<>
    <PageHead eyebrow={label.toUpperCase()} title={`${label} items`} crumbs={[["Orders", "/account/orders"], [o.id, `/account/orders/${o.id}`], [label]]} sub={`Order ${o.id} · delivered ${fmtDate(deliveredAt(o), false)} · 30-day window`} />
    <form className="grid-2" noValidate onSubmit={submit(send)}>
      <div className="panel stack">
        <h3>Which items?</h3>
        {o.items.map(x => { const p = getProduct(x.id); return <div key={x.key}>
          <label className="opt-card" style={{ cursor: "pointer" }}><input type="checkbox" checked={sel.includes(x.key)} onChange={() => setSel(s => s.includes(x.key) ? s.filter(k => k !== x.key) : [...s, x.key])} style={{ accentColor: "var(--orange)" }} />
            <img src={x.img} alt="" style={{ width: 52, height: 52, borderRadius: 14, objectFit: "cover", filter: x.filter }} /><div className="opt-txt"><b>{x.name}</b><span className="muted small">{[x.color, x.size, `Qty ${x.qty}`].filter(Boolean).join(" · ")}</span></div><span className="opt-right">{inr(x.price * x.qty)}</span></label>
          {type === "exchange" && sel.includes(x.key) && p && (p.sizes || p.colors.length > 1) && <div className="row" style={{ margin: "10px 0 0 34px" }}>
            {p.sizes && <select className="sel" aria-label="New size" value={swap[x.key]?.size || x.size} onChange={e => setSwap(s => ({ ...s, [x.key]: { ...s[x.key], size: e.target.value } }))}>{p.sizes.map(z => <option key={z}>{z}</option>)}</select>}
            {p.colors.length > 1 && <select className="sel" aria-label="New colour" value={swap[x.key]?.color || x.color} onChange={e => setSwap(s => ({ ...s, [x.key]: { ...s[x.key], color: e.target.value } }))}>{p.colors.map(c => <option key={c.name}>{c.name}</option>)}</select>}
          </div>}
        </div>; })}
        {errors.items && <em className="small" role="alert" style={{ color: "#d42b2b", fontStyle: "normal" }}>{errors.items}</em>}
        <Select label="Reason" placeholder="Choose a reason" options={REASONS.return} error={errors.reason} {...bind("reason")} />
        <Textarea label="Details (optional)" maxLength={400} placeholder="Tell us more to speed things up" {...bind("note")} />
      </div>
      <div className="panel stack">
        {type === "return" ? <><h3>Refund to</h3><div className="opts">
          <OptionCard name="rm" checked={method === "original"} onSelect={() => setMethod("original")} icon="card" title={cod ? "Bank transfer" : o.payment?.label || "Original payment method"} sub="3–7 working days after pickup" />
          <OptionCard name="rm" checked={method === "points"} onSelect={() => setMethod("points")} icon="party" title="Bloom points" sub="Instant, as soon as the item is picked up" />
        </div><div className="sum-rows"><b>Refund amount</b><b>{inr(Math.max(0, amount))}</b></div></>
          : <><h3>Exchange</h3><p className="muted">We'll pick up the items and ship the replacement at no extra cost.</p></>}
        <h3 style={{ marginTop: 8 }}>Pickup from</h3>{o.address && <p className="muted">{o.address.name}, {fmtAddress(o.address)}</p>}
        <button className="btn btn-dark" style={{ alignSelf: "flex-start" }} disabled={sending}>{sending ? "Sending…" : `Request ${label.toLowerCase()}`}</button>
      </div>
    </form>
  </>);
}
