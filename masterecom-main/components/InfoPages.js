"use client";
import { useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { useStore } from "./Store";
import Icon from "./Icon";
import { FAQ } from "./Extras";
import { PageHead, useForm, Input, Select, Textarea, Tabs } from "./ui";
import { TOPICS } from "./account/Pages";
import { faqs } from "@/lib/services/catalog";
import { tickets } from "@/lib/services/account";
import { brand } from "@/lib/brand";

const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name."),
  email: z.string().trim().email("Enter a valid email address."),
  topic: z.string().min(1, "Choose a topic."),
  order: z.string().regex(/^([A-Z]{2}\d{6,})?$/i, "Order IDs look like BL12345678.").optional(),
  message: z.string().trim().min(15, "Tell us a bit more (15+ characters)."),
});
export function ContactForm() {
  const { user, notify } = useStore();
  const [sent, setSent] = useState(null); const [busy, setBusy] = useState(false);
  const { errors, bind, submit, setValues } = useForm(contactSchema, { name: user?.name || "", email: user?.email || "", topic: "", order: "", message: "" });
  if (sent) return <div className="panel stack" role="status"><span className="opt-ic"><Icon name="check" /></span><h3>Thanks, we've got it</h3><p className="muted">Your reference is <b>{sent}</b>. We reply within 24 hours on working days.</p>
    <div className="btn-row">{user && <Link href={`/account/support/${sent}`} className="btn btn-dark sm">View ticket</Link>}<button className="btn btn-outline sm" onClick={() => { setSent(null); setValues(v => ({ ...v, topic: "", order: "", message: "" })); }}>Send another</button></div></div>;
  return (
    <form className="panel form" noValidate onSubmit={submit(d => { setBusy(true); setTimeout(async () => { try { const t = await tickets.create({ subject: `${d.topic}${d.order ? ` · ${d.order.toUpperCase()}` : ""}`, topic: d.topic, order: d.order?.toUpperCase(), message: d.message, name: d.name, email: d.email }); setSent(t.id); notify("Message sent"); } catch (e) { notify(e.message); } setBusy(false); }, 600); })}>
      <h3>Send us a message</h3>
      <div className="row2"><Input label="Name" autoComplete="name" error={errors.name} {...bind("name")} /><Input label="Email" type="email" autoComplete="email" error={errors.email} {...bind("email")} /></div>
      <div className="row2"><Select label="Topic" placeholder="Choose a topic" options={TOPICS} error={errors.topic} {...bind("topic")} /><Input label="Order ID (optional)" placeholder="BL12345678" error={errors.order} {...bind("order")} /></div>
      <Textarea label="Message" maxLength={2000} error={errors.message} {...bind("message")} />
      <p className="muted small">Demo: messages are saved as a support ticket in this browser only.</p>
      <button className={`btn btn-dark ${busy ? "loading" : ""}`} disabled={busy}>Send message</button>
    </form>
  );
}

export function FaqBrowser() {
  const groups = [...new Set(faqs.map(f => f[0]))];
  const [g, setG] = useState("All"); const [q, setQ] = useState("");
  const items = faqs.filter(f => (g === "All" || f[0] === g) && (!q || (f[1] + f[2]).toLowerCase().includes(q.toLowerCase()))).map(f => [f[1], f[2]]);
  return (<>
    <div className="toolbar"><label className="search-in"><Icon name="search" size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search questions" aria-label="Search questions" /></label></div>
    <Tabs tabs={["All", ...groups]} value={g} onChange={setG} />
    {items.length ? <FAQ key={g + q} items={items} title={g === "All" ? "Everything you need to know" : g} more={false} />
      : <div className="empty"><p>No answers match “{q}”.</p><Link href="/contact" className="btn btn-dark">Ask us directly</Link></div>}
  </>);
}

export const ContactCards = () => (
  <div className="stack">
    {[["search", "Email", brand.email, `mailto:${brand.email}`], ["sound", "Phone", `${brand.phone} · ${brand.hours}`, `tel:${brand.phone.replace(/\s/g, "")}`], ["pin", "Office", brand.address, null]].map(([ic, t, d, h]) =>
      <div key={t} className="panel row" style={{ gap: 14, alignItems: "flex-start" }}><span className="opt-ic"><Icon name={ic} /></span><div><b>{t}</b><p className="muted">{h ? <a href={h}>{d}</a> : d}</p></div></div>)}
    <div className="panel"><b>Quick help</b><div className="btn-row" style={{ marginTop: 10 }}><Link href="/account/orders" className="btn btn-outline sm">Track order</Link><Link href="/policies/returns" className="btn btn-outline sm">Returns</Link><Link href="/faq" className="btn btn-outline sm">FAQ</Link></div></div>
  </div>
);
export { PageHead };
