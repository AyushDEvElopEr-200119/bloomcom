"use client";
/* Account pages other than orders. All data is demo data stored in this browser (see lib/data/db.js). */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { useStore } from "../Store";
import Icon from "../Icon";
import AddressForm, { fmtAddress } from "../AddressForm";
import { OrderRow } from "./Orders";
import { PageHead, Pill, Empty, Modal, ConfirmDialog, Pagination, usePaged, useNow, useForm, Input, Select, Textarea, Stars, Tabs } from "../ui";
import { inr, getProduct } from "@/lib/products";
import { coupons } from "@/lib/services/catalog";
import { refundsOf, stageIndex, DELIVERED, fmtDate } from "@/lib/services/orders";
import { live } from "@/lib/data/live";
import { account as acctSvc, useDb, addresses as addrSvc, points as ptsSvc, notifications as notifSvc, tickets as tkSvc, reviews as revSvc, profile as profSvc } from "@/lib/services/account";

/* ---------- Overview ---------- */
export function Dashboard() {
  const { user, orders, wish } = useStore(); const now = useNow(5000);
  const pts = ptsSvc.balance(useDb("points") || []);
  const active = orders.filter(o => !o.cancelledAt && !o.ret && stageIndex(o, now) < DELIVERED).length;
  const tiles = [["Orders", orders.length, "/account/orders"], ["In progress", active, "/account/orders"], ["Bloom points", pts, "/account/points"], ["Wishlist", wish.length, "/wishlist"]];
  return (<>
    <PageHead eyebrow="MY ACCOUNT" title={`Hello, ${user.name.split(" ")[0]}`} sub={`Member since ${fmtDate(user.since, false)}`} />
    {!user.emailVerified && <div className="demo-note" style={{ marginBottom: 20 }}><Icon name="lock" size={16} /><span>Your email isn't verified yet. <Link href="/verify-email" className="link-btn">Verify now</Link> to get order updates.</span></div>}
    <div className="stat-tiles">{tiles.map(([l, v, h]) => <Link key={l} href={h} className="stat-tile"><span>{l}</span><b>{v}</b></Link>)}</div>
    <div className="row between" style={{ margin: "8px 0 14px" }}><h3 style={{ fontSize: 22, fontWeight: 600 }}>Recent orders</h3>{orders.length > 0 && <Link href="/account/orders" className="link-btn">View all</Link>}</div>
    {orders.length ? orders.slice(0, 3).map(o => <OrderRow key={o.id} o={o} now={now} />) : <Empty title="No orders yet" body="When you place an order, you can track it here." action={<Link href="/shop" className="btn btn-dark">Start shopping</Link>} />}
    <div className="grid-3" style={{ marginTop: 24 }}>
      {[["pin", "Addresses", "Manage where we deliver", "/account/addresses"], ["party", "Coupons", `${coupons.length} offers available`, "/account/coupons"], ["search", "Help & support", "Raise or track a ticket", "/account/support"]].map(([ic, t, d, h]) =>
        <Link key={t} href={h} className="panel row" style={{ gap: 14 }}><span className="opt-ic"><Icon name={ic} /></span><div><b>{t}</b><p className="muted small">{d}</p></div></Link>)}
    </div>
  </>);
}

/* ---------- Profile ---------- */
const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name."),
  phone: z.string().regex(/^([6-9]\d{9})?$/, "Enter a valid 10-digit mobile number."),
  dob: z.string().optional(), gender: z.string().optional(),
});
export function Profile() {
  const { user, login, notify } = useStore(); const saved = useDb("profile");
  const { errors, bind, submit, setValues } = useForm(profileSchema, { name: user.name, phone: user.phone || "", dob: "", gender: "" });
  useEffect(() => { if (saved) setValues(v => ({ ...v, ...saved, name: user.name, phone: user.phone || saved.phone || "" })); }, [saved]); // eslint-disable-line
  const pw = useForm(z.object({ current: z.string().min(1, "Enter your current password."), next: z.string().min(8, "Use at least 8 characters.").regex(/\d/, "Add at least one number.") }), { current: "", next: "" });
  return (<>
    <PageHead eyebrow="PROFILE" title="My profile" sub="Keep your details up to date for faster checkout." />
    <div className="grid-2">
      <form className="panel form" noValidate onSubmit={submit(async d => {
        if (user.account) { try { const u = await acctSvc.update({ name: d.name, phone: d.phone }); login({ ...u, silent: true }); } catch (e) { return notify(e.message); } }
        else login({ ...user, name: d.name, phone: d.phone, silent: true });
        profSvc.save(d); notify("Profile saved"); })}>
        <h3>Personal details</h3>
        <Input label="Full name" autoComplete="name" error={errors.name} {...bind("name")} />
        <Field label="Email" aside={user.emailVerified ? <Pill tone="ok">Verified</Pill> : <Link href="/verify-email" className="fld-link">Verify</Link>}><input value={user.email} readOnly aria-readonly /></Field>
        <Input label="Mobile number" inputMode="numeric" autoComplete="tel-national" error={errors.phone} {...bind("phone", v => v.replace(/\D/g, "").slice(0, 10))} />
        <div className="row2"><Input label="Date of birth (optional)" type="date" {...bind("dob")} /><Select label="Gender (optional)" placeholder="Prefer not to say" options={["Female", "Male", "Non-binary"]} {...bind("gender")} /></div>
        <button className="btn btn-dark">Save changes</button>
      </form>
      <form className="panel form" noValidate onSubmit={pw.submit(async d => {
        if (user.account) { try { await acctSvc.password(d.current, d.next); } catch (e) { pw.setErrors({ current: e.message }); return; } }
        pw.setValues({ current: "", next: "" }); notify(user.account ? "Password updated. Other devices are signed out." : "Password updated (demo: nothing stored)"); })}>
        <h3>Change password</h3>
        <Input label="Current password" type="password" autoComplete="current-password" error={pw.errors.current} {...pw.bind("current")} />
        <Input label="New password" type="password" autoComplete="new-password" error={pw.errors.next} hint="At least 8 characters, including a number." {...pw.bind("next")} />
        <p className="auth-note" style={{ textAlign: "left" }}>{user.account ? "You'll stay signed in here; other devices are signed out." : "Demo: passwords are validated here and never stored."}</p>
        <button className="btn btn-outline">Update password</button>
      </form>
    </div>
  </>);
}
function Field({ label, aside, children }) { return <label className="fld"><span>{label}{aside}</span>{children}</label>; }

/* ---------- Addresses ---------- */
export function Addresses() {
  const list = useDb("addresses") || []; const { notify } = useStore();
  const [edit, setEdit] = useState(null); const [del, setDel] = useState(null);
  return (<>
    <PageHead eyebrow="ADDRESSES" title="My addresses" sub="Saved addresses show up at checkout." actions={<button className="btn btn-dark sm" onClick={() => setEdit({})}><Icon name="plus" size={14} /> Add address</button>} />
    {!list.length ? <Empty art="lost" title="No saved addresses" body="Add one now and checkout gets faster." action={<button className="btn btn-dark" onClick={() => setEdit({})}>Add address</button>} />
      : <div className="grid-2">{list.map(a => <div key={a.id} className="panel stack" style={{ gap: 8 }}>
        <div className="row between"><b>{a.name}</b><span className="row" style={{ gap: 6 }}><Pill tone="mute">{a.label}</Pill>{a.def && <Pill tone="ok">Default</Pill>}</span></div>
        <p className="muted">{fmtAddress(a)}</p><p className="muted small">{a.phone}</p>
        <div className="btn-row" style={{ marginTop: 6 }}><button className="btn btn-outline sm" onClick={() => setEdit(a)}>Edit</button>
          {!a.def && <button className="btn btn-outline sm" onClick={() => { addrSvc.setDefault(a.id); notify("Default address updated"); }}>Set as default</button>}
          <button className="btn btn-outline sm" onClick={() => setDel(a)}>Delete</button></div>
      </div>)}</div>}
    <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit address" : "Add address"} wide>
      {edit && <AddressForm initial={edit.id ? edit : undefined} onCancel={() => setEdit(null)} onSave={a => { addrSvc.save(a); setEdit(null); notify(edit.id ? "Address updated" : "Address added"); }} />}
    </Modal>
    <ConfirmDialog open={!!del} title="Delete this address?" body={del && `${del.name}, ${fmtAddress(del)}`} confirm="Delete" tone="danger" onClose={() => setDel(null)} onConfirm={() => { addrSvc.remove(del.id); setDel(null); notify("Address deleted"); }} />
  </>);
}

/* ---------- Refunds ---------- */
export function Refunds() {
  const { orders } = useStore(); const now = useNow(3000);
  const list = refundsOf(orders, now); const returns = orders.filter(o => o.ret);
  const tone = s => s === "Refunded" ? "ok" : s === "Initiated" || s === "Processing" ? "info" : "warn";
  return (<>
    <PageHead eyebrow="RETURNS & REFUNDS" title="Returns & refunds" sub="Refunds reach your bank 3–7 working days after they're issued." />
    {!list.length && !returns.length ? <Empty title="No returns or refunds" body="Returns, exchanges and refunds will show up here." action={<Link href="/account/orders" className="btn btn-dark">My orders</Link>} /> : <>
      {list.length > 0 && <div className="table-wrap"><table className="table"><thead><tr><th>Refund</th><th>Order</th><th>Reason</th><th>To</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>{list.map(r => <tr key={r.id}><td>{r.id}<br /><small className="muted">{fmtDate(r.at)}</small></td><td><Link href={`/account/orders/${r.order}`} className="link-btn">{r.order}</Link></td><td>{r.reason}</td><td>{r.method}</td><td><b>{inr(r.amount)}</b></td><td><Pill tone={tone(r.status)}>{r.status}</Pill></td></tr>)}</tbody></table></div>}
      {returns.filter(o => o.ret.type === "exchange").length > 0 && <><h3 style={{ fontSize: 22, fontWeight: 600, margin: "28px 0 14px" }}>Exchanges</h3>{returns.filter(o => o.ret.type === "exchange").map(o => <OrderRow key={o.id} o={o} now={now} />)}</>}
    </>}
    <p className="muted small" style={{ marginTop: 20 }}>Read our <Link href="/policies/returns" className="link-btn">return and refund policy</Link>.</p>
  </>);
}

/* ---------- Reviews ---------- */
const reviewSchema = z.object({ rating: z.number().min(1, "Choose a star rating."), title: z.string().trim().min(3, "Add a short title."), text: z.string().trim().min(10, "Tell us a bit more (10+ characters).") });
export function Reviews() {
  const { orders, notify } = useStore(); const mine = useDb("reviews") || []; const sp = useSearchParams(); const now = useNow(10000);
  const [tab, setTab] = useState("pending"); const [open, setOpen] = useState(null);
  const delivered = orders.filter(o => !o.cancelledAt && stageIndex(o, now) === DELIVERED);
  const pending = delivered.flatMap(o => o.items.map(x => ({ order: o.id, pid: x.id, name: x.name, img: x.img }))).filter(x => !mine.some(r => r.pid === x.pid && r.order === x.order));
  const f = useForm(reviewSchema, { rating: 0, title: "", text: "" });
  useEffect(() => { const pid = +sp.get("pid"), order = sp.get("order"); if (pid && order) { const p = getProduct(pid); if (p) setOpen({ pid, order, name: p.name, img: p.img }); } }, [sp]);
  useEffect(() => { if (open) { const r = mine.find(x => x.pid === open.pid && x.order === open.order); f.setValues(r ? { rating: r.rating, title: r.title, text: r.text } : { rating: 0, title: "", text: "" }); f.setErrors({}); } }, [open]); // eslint-disable-line
  return (<>
    <PageHead eyebrow="REVIEWS" title="My reviews" sub="Reviews help other shoppers. They appear on the product page." />
    <Tabs tabs={[["pending", `To review (${pending.length})`], ["done", `Published (${mine.length})`]]} value={tab} onChange={setTab} />
    <div style={{ marginTop: 20 }}>
      {tab === "pending" && (!pending.length ? <Empty art="heart" title="Nothing to review" body="Delivered items you haven't reviewed will show here." /> :
        <div className="grid-2">{pending.map(x => <div key={x.order + x.pid} className="panel row" style={{ gap: 14 }}><img src={x.img} alt="" style={{ width: 64, height: 64, borderRadius: 16, objectFit: "cover" }} /><div style={{ flex: 1 }}><b>{x.name}</b><p className="muted small">Order {x.order}</p></div><button className="btn btn-dark sm" onClick={() => setOpen(x)}>Review</button></div>)}</div>)}
      {tab === "done" && (!mine.length ? <Empty art="heart" title="No reviews yet" /> : mine.map(r => { const p = getProduct(r.pid); return <div key={r.id} className="panel" style={{ marginBottom: 12 }}>
        <div className="row between"><Link href={`/product/${r.pid}`}><b>{p?.name}</b></Link><Stars value={r.rating} /></div><p style={{ marginTop: 8 }}><b>{r.title}</b></p><p className="muted">{r.text}</p>
        <div className="btn-row" style={{ marginTop: 10 }}><button className="btn btn-outline sm" onClick={() => setOpen({ pid: r.pid, order: r.order, name: p?.name, img: p?.img })}>Edit</button><button className="btn btn-outline sm" onClick={() => { revSvc.remove(r.id); notify("Review deleted"); }}>Delete</button></div></div>; }))}
    </div>
    <Modal open={!!open} onClose={() => setOpen(null)} title={`Review ${open?.name || ""}`}>
      <form className="form" noValidate onSubmit={f.submit(d => { revSvc.save({ ...d, pid: open.pid, order: open.order }); setOpen(null); setTab("done"); notify(live.on ? "Thanks! Your review will appear once it's approved." : "Thanks! Your review is live."); })}>
        <div className="fld"><span>Your rating</span><Stars value={f.values.rating} size={28} onChange={n => f.set("rating", n)} />{f.errors.rating && <em>{f.errors.rating}</em>}</div>
        <Input label="Title" maxLength={80} error={f.errors.title} {...f.bind("title")} />
        <Textarea label="Your review" maxLength={1000} error={f.errors.text} {...f.bind("text")} />
        <button className="btn btn-dark">Publish review</button>
      </form>
    </Modal>
  </>);
}

/* ---------- Coupons ---------- */
export function Coupons() {
  const { notify } = useStore();
  const copy = c => { navigator.clipboard?.writeText(c.code).catch(() => {}); sessionStorage.setItem("bloom:coupon", c.code); notify(`${c.code} copied and saved for checkout`); };
  return (<>
    <PageHead eyebrow="OFFERS" title="Coupons" sub="Tap a code to copy it. It's also applied automatically at checkout." />
    <div className="stack">{coupons.map(c => { const exp = new Date(c.expires) < new Date(); return (
      <div key={c.code} className="coupon-card" style={{ opacity: exp ? .5 : 1 }}>
        <div><code>{c.code}</code><p><b>{c.title}</b></p><p className="muted small">{c.min ? `On orders above ${inr(c.min)} · ` : ""}{c.max ? `Up to ${inr(c.max)} off · ` : ""}Valid till {fmtDate(c.expires, false)}</p></div>
        {exp ? <Pill tone="mute">Expired</Pill> : <button className="btn btn-outline sm" onClick={() => copy(c)}>Copy code</button>}
      </div>); })}</div>
  </>);
}

/* ---------- Points ---------- */
export function Points() {
  const list = useDb("points") || []; const bal = ptsSvc.balance(list); const pg = usePaged(list, 10); const cfg = useDb("pointsCfg");
  return (<>
    <PageHead eyebrow="LOYALTY" title="Bloom points" sub={cfg?.enabled === false ? "Points are paused right now." : `Earn ${cfg?.per100 ?? 5} points per ₹100${cfg ? " when an order is delivered" : ""}. 1 point = ₹1 off, up to ${(cfg?.maxPct ?? 50) === 50 ? "half" : `${cfg.maxPct}%`} of any order.`} actions={<Link href="/shop" className="btn btn-dark sm">Shop & earn</Link>} />
    <div className="stat-tiles" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
      <div className="stat-tile"><span>Balance</span><b>{bal}</b></div>
      <div className="stat-tile"><span>Worth</span><b>{inr(bal)}</b></div>
      <div className="stat-tile"><span>Earned to date</span><b>{list.filter(x => x.pts > 0).reduce((a, x) => a + x.pts, 0)}</b></div>
    </div>
    <div className="table-wrap"><table className="table"><thead><tr><th>Date</th><th>Activity</th><th style={{ textAlign: "right" }}>Points</th></tr></thead>
      <tbody>{pg.slice.map(x => <tr key={x.id}><td>{fmtDate(x.at, false)}</td><td>{x.label}</td><td style={{ textAlign: "right", fontWeight: 700, color: x.pts < 0 ? "#b42318" : "#1f7a3d" }}>{x.pts > 0 ? "+" : ""}{x.pts}</td></tr>)}</tbody></table></div>
    <Pagination {...pg} />
  </>);
}

/* ---------- Notifications ---------- */
export function Notifications() {
  const list = useDb("notifications") || []; const router = useRouter(); const [f, setF] = useState("all");
  const shown = f === "unread" ? list.filter(n => !n.read) : list;
  return (<>
    <PageHead eyebrow="INBOX" title="Notifications" actions={list.some(n => !n.read) && <button className="btn btn-outline sm" onClick={() => notifSvc.read()}>Mark all as read</button>} />
    <Tabs tabs={[["all", "All"], ["unread", `Unread (${list.filter(n => !n.read).length})`]]} value={f} onChange={setF} />
    <div style={{ marginTop: 20 }}>{!shown.length ? <Empty art="bag" title="You're all caught up" /> : shown.map(n => (
      <div key={n.id} className={`notif ${n.read ? "" : "unread"}`}>
        <span className="opt-ic"><Icon name="sound" size={16} /></span>
        <button style={{ flex: 1, textAlign: "left", border: 0, background: "none", color: "inherit", padding: 0 }} onClick={() => { notifSvc.read(n.id); if (n.href) router.push(n.href); }}><b>{n.title}</b><p className="muted small">{n.body}</p><small className="muted">{fmtDate(n.at)}</small></button>
        <button className="icon-btn" onClick={() => notifSvc.remove(n.id)} aria-label="Delete notification"><Icon name="close" size={14} /></button>
      </div>))}</div>
  </>);
}

/* ---------- Support ---------- */
const ticketSchema = z.object({ topic: z.string().min(1, "Choose a topic."), order: z.string().optional(), subject: z.string().trim().min(4, "Add a short subject."), message: z.string().trim().min(15, "Describe the issue (15+ characters).") });
export const TOPICS = ["Order status", "Payment issue", "Return or refund", "Damaged item", "Account", "Other"];
export function Support() {
  const { user, orders, notify } = useStore(); const list = useDb("tickets") || []; const sp = useSearchParams(); const router = useRouter();
  const [open, setOpen] = useState(false); const [q, setQ] = useState("");
  const f = useForm(ticketSchema, { topic: "", order: "", subject: "", message: "" });
  useEffect(() => { const o = sp.get("order"); if (o) { f.setValues(v => ({ ...v, order: o, topic: "Order status" })); setOpen(true); } }, [sp]); // eslint-disable-line
  const shown = list.filter(t => !q || (t.id + t.subject).toLowerCase().includes(q.toLowerCase()));
  const tone = s => s === "Closed" ? "mute" : s === "Open" ? "info" : "warn";
  return (<>
    <PageHead eyebrow="HELP" title="Support tickets" sub="We reply within 24 hours, Mon–Sat." actions={<button className="btn btn-dark sm" onClick={() => setOpen(true)}><Icon name="plus" size={14} /> New ticket</button>} />
    {list.length > 0 && <div className="toolbar"><label className="search-in"><Icon name="search" size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search tickets" aria-label="Search tickets" /></label></div>}
    {!list.length ? <Empty title="No tickets yet" body="Raise a ticket for anything an FAQ doesn't answer." action={<button className="btn btn-dark" onClick={() => setOpen(true)}>Raise a ticket</button>} />
      : <div className="table-wrap"><table className="table"><thead><tr><th>Ticket</th><th>Subject</th><th>Topic</th><th>Updated</th><th>Status</th></tr></thead>
        <tbody>{shown.map(t => <tr key={t.id} onClick={() => router.push(`/account/support/${t.id}`)} style={{ cursor: "pointer" }}><td><Link href={`/account/support/${t.id}`} className="link-btn">{t.id}</Link></td><td>{t.subject}</td><td>{t.topic}</td><td>{fmtDate(t.thread[t.thread.length - 1].at)}</td><td><Pill tone={tone(t.status)}>{t.status}</Pill></td></tr>)}</tbody></table></div>}
    <Modal open={open} onClose={() => setOpen(false)} title="New support ticket" wide>
      <form className="form" noValidate onSubmit={f.submit(async d => { let t; try { t = await tkSvc.create({ ...d, name: user.name, email: user.email }); } catch (e) { notify(e.message); return; } setOpen(false); f.setValues({ topic: "", order: "", subject: "", message: "" }); notify(`Ticket ${t.id} created`); router.push(`/account/support/${t.id}`); })}>
        <div className="row2"><Select label="Topic" placeholder="Choose a topic" options={TOPICS} error={f.errors.topic} {...f.bind("topic")} />
          <Select label="Related order (optional)" placeholder="None" options={orders.map(o => o.id)} {...f.bind("order")} /></div>
        <Input label="Subject" maxLength={100} error={f.errors.subject} {...f.bind("subject")} />
        <Textarea label="Message" maxLength={2000} error={f.errors.message} {...f.bind("message")} />
        <button className="btn btn-dark">Submit ticket</button>
      </form>
    </Modal>
  </>);
}

export function TicketDetail({ id }) {
  const t = (useDb("tickets") || []).find(x => x.id === id); const { notify } = useStore();
  useEffect(() => { tkSvc.sync(id); const i = setInterval(() => tkSvc.sync(id), 20000); return () => clearInterval(i); }, [id]); // staff replies from Supervision
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  if (!t) return <Empty art="lost" title="Ticket not found" action={<Link href="/account/support" className="btn btn-dark">All tickets</Link>} />;
  return (<>
    <PageHead eyebrow={t.id} title={t.subject} crumbs={[["Account", "/account"], ["Support", "/account/support"], [t.id]]} sub={<>{t.topic}{t.order && <> · Order <Link href={`/account/orders/${t.order}`} className="link-btn">{t.order}</Link></>} · Opened {fmtDate(t.at)}</>}
      actions={<><Pill tone={t.status === "Closed" ? "mute" : "info"}>{t.status}</Pill>{t.status !== "Closed" && <button className="btn btn-outline sm" onClick={() => { tkSvc.close(t.id); notify("Ticket closed"); }}>Close ticket</button>}</>} />
    <div className="panel thread">{t.thread.map((m, i) => <div key={i} className={`msg ${m.from === "you" ? "me" : ""}`}><small style={{ opacity: .7 }}>{m.from === "you" ? "You" : m.from} · {fmtDate(m.at)}</small><p>{m.text}</p></div>)}</div>
    {t.status !== "Closed" && <form className="panel form" style={{ marginTop: 16 }} onSubmit={e => { e.preventDefault(); if (msg.trim().length < 2) return setErr("Write a message first."); tkSvc.reply(t.id, msg.trim()); setMsg(""); setErr(""); }}>
      <Textarea label="Reply" value={msg} onChange={e => { setMsg(e.target.value); setErr(""); }} error={err} /><button className="btn btn-dark">Send reply</button></form>}
  </>);
}
