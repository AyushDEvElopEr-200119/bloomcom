import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ExternalLink, FileText, MapPin, Pencil, Printer, Receipt, Tag, Truck } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { useAction, useCan } from "@/app/hooks";
import { Badge, Button, Card, ConfirmDialog, DL, ErrorState, Field, Input, Modal, Notice, PageHeader, Select, Skeleton, Textarea, Toggle, clsx } from "@/components/ui";
import { Timeline } from "@/components/data/Timeline";
import { ORDER_ACTIONS, ORDER_FLOW, ORDER_LABELS, PAY_LABEL, RETURN_LABELS } from "@/lib/constants";
import { dateTime, inr, title } from "@/lib/format";

export default function OrderDetail() {
  const { id } = useParams(); const can = useCan(); const manage = can("orders:manage");
  const { data: o, isLoading, error, refetch } = useGetQuery({ path: `/orders/${id}` });
  const [run, { isLoading: busy }] = useAction();
  const [cancelOpen, setCancelOpen] = useState(false); const [reason, setReason] = useState("");
  const [refundOpen, setRefundOpen] = useState(false); const [addrOpen, setAddrOpen] = useState(false);
  const [note, setNote] = useState(""); const [internal, setInternal] = useState(true);
  const { data: couriers } = useGetQuery({ path: "/couriers", params: { pageSize: 50 } }, { skip: !manage });
  const [courierId, setCourierId] = useState("");

  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !o) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-72" /></div>;

  const forward = o.next.filter((s: string) => !["cancelled", "failed"].includes(s));
  const move = (status: string, extra: object = {}) => run({ path: `/orders/${o.id}/status`, body: { status, ...extra } }, `${o.number}: ${ORDER_LABELS[status]}`);
  const stepIdx = o.status === "returned" ? ORDER_FLOW.indexOf("delivered") : ORDER_FLOW.indexOf(o.status);
  const ship = o.shipments.find((s: any) => s.type === "forward");

  return (
    <>
      <PageHeader back={{ to: "/orders", label: "Orders" }}
        title={<span className="flex flex-wrap items-center gap-2">{o.number}<Badge status={o.status}>{ORDER_LABELS[o.status]}</Badge><Badge status={o.paymentStatus} /></span>}
        subtitle={`Placed ${dateTime(o.placedAt)} · ${PAY_LABEL[o.paymentMethod]} · ${o.deliveryOption} delivery${o.warehouse ? ` · ships from ${o.warehouse.code}` : ""}`}
        actions={<>
          {o.invoice && <Button icon={<FileText className="size-4" />} onClick={() => window.open(`/print/invoice/${o.id}`, "_blank")}>Invoice</Button>}
          {ship && <Button icon={<Printer className="size-4" />} onClick={() => window.open(`/print/label/${o.id}`, "_blank")}>Shipping label</Button>}
          {manage && o.next.includes("cancelled") && <Button variant="ghost" className="text-red-600" onClick={() => setCancelOpen(true)}>Cancel order</Button>}
        </>} />

      {/* progress + next action */}
      {!["cancelled", "failed"].includes(o.status) && (
        <Card className="mb-4">
          <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Order progress">
            {ORDER_FLOW.filter(s => !(o.paymentMethod === "cod" && s === "payment_verified")).map(s => { const i = ORDER_FLOW.indexOf(s); const done = i <= stepIdx; return (
              <li key={s} className="min-w-[88px] flex-1"><div className={clsx("h-1.5 rounded-full", done ? "bg-brand" : "bg-surface-2")} /><p className={clsx("mt-1.5 text-[11px] font-semibold leading-tight", i === stepIdx ? "text-ink" : "text-muted")}>{ORDER_LABELS[s]}</p></li>
            ); })}
          </ol>
          {manage && forward.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="mr-1 text-sm text-muted">Next step:</span>
              {forward.includes("ready_to_ship") && !ship && <Select aria-label="Courier" className="h-9 w-48" value={courierId} onChange={e => setCourierId(e.target.value)} options={(couriers?.data ?? []).filter((c: any) => c.active).map((c: any) => ({ value: c.id, label: c.name }))} placeholder="Auto-pick courier" />}
              {forward.map((s: string, i: number) => <Button key={s} variant={i === 0 ? "primary" : "secondary"} loading={busy} onClick={() => move(s, s === "ready_to_ship" && courierId ? { courierId: Number(courierId) } : {})}>{ORDER_ACTIONS[s]}</Button>)}
            </div>
          )}
        </Card>
      )}
      {o.status === "cancelled" && <div className="mb-4"><Notice tone="warn">Cancelled: {o.cancelReason}</Notice></div>}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title={`Items (${o.items.length})`} padded={false}>
            <table className="w-full text-sm"><tbody>
              {o.items.map((i: any) => (
                <tr key={i.id} className="border-b border-line">
                  <td className="w-14 py-3 pl-4">{i.image ? <img src={i.image} alt="" className="size-11 rounded-lg object-cover" /> : <div className="size-11 rounded-lg bg-surface-2" />}</td>
                  <td className="px-3 py-3">{i.variant?.product ? <Link to={`/products/${i.variant.product.id}`} className="font-semibold hover:text-brand">{i.name}</Link> : <b>{i.name}</b>}<p className="text-xs text-muted">{i.options} · SKU {i.sku}</p>{i.returned > 0 && <Badge tone="gray" className="mt-1">{i.returned} returned</Badge>}</td>
                  <td className="px-3 py-3 text-right text-muted tabular">{inr(i.price)} × {i.qty}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular">{inr(i.price * i.qty)}</td>
                </tr>
              ))}
            </tbody></table>
            <div className="ml-auto max-w-xs space-y-1.5 p-4 text-sm">
              {[["Subtotal", o.subtotal], [`Discount${o.couponCode ? ` (${o.couponCode})` : ""}`, -o.discount], ["Bloom points", -o.pointsUsed], ["Shipping", o.shippingFee], ["COD fee", o.codFee]].filter(([k, v]) => v !== 0 || k === "Subtotal" || k === "Shipping").map(([k, v]) => <div key={k as string} className="flex justify-between"><span className="text-muted">{k}</span><span className="tabular">{(v as number) < 0 ? `−${inr(-(v as number))}` : inr(v as number)}</span></div>)}
              <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold"><span>Total</span><span className="tabular">{inr(o.total)}</span></div>
              <p className="text-right text-xs text-muted">Includes GST {inr(o.tax)}</p>
            </div>
          </Card>

          <Card title="Payments & refunds" actions={can("payments:manage") && o.refundable > 0 && <Button size="sm" icon={<Receipt className="size-4" />} onClick={() => setRefundOpen(true)}>Refund</Button>}>
            {o.transactions.length === 0 && o.refunds.length === 0 ? <p className="text-sm text-muted">{o.paymentMethod === "cod" ? "Cash will be collected on delivery." : "No transactions yet."}</p> : (
              <ul className="divide-y divide-line text-sm">
                {o.transactions.map((t: any) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><b className="capitalize">{t.type}</b> via {t.gateway} · <span className="text-muted">{t.ref}</span>{t.message && <span className="block text-xs text-muted">{t.message}</span>}</span><span className="flex items-center gap-2"><Badge status={t.status} /><b className="tabular">{t.type === "refund" ? "−" : ""}{inr(t.amount)}</b></span></li>)}
                {o.refunds.map((r: any) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>Refund <b>{r.number}</b>{r.partial && " (partial)"} · {r.reason}{r.creditNote && <span className="block text-xs text-muted">Credit note {r.creditNote.number}</span>}</span><span className="flex items-center gap-2"><Badge status={r.status} />{r.status === "pending" && can("payments:manage") && <Button size="sm" onClick={() => run({ path: `/refunds/${r.id}/status`, body: { status: "completed" } }, `Refund ${r.number} completed`)}>Complete</Button>}<b className="tabular">{inr(r.amount)}</b></span></li>)}
              </ul>
            )}
            {o.refundable > 0 && <p className="mt-2 text-xs text-muted">Up to {inr(o.refundable)} can still be refunded.</p>}
          </Card>

          <Card title="Timeline">
            {manage && (
              <form className="mb-5 space-y-2" onSubmit={async e => { e.preventDefault(); if (!note.trim()) return; if (await run({ path: `/orders/${o.id}/notes`, body: { body: note, internal } }, "Note added")) setNote(""); }}>
                <Textarea aria-label="Add a note" value={note} onChange={e => setNote(e.target.value)} placeholder="Add a note about this order…" rows={2} className="min-h-0" />
                <div className="flex items-center justify-between"><Toggle checked={internal} onChange={setInternal} label="Internal (staff only)" /><Button type="submit" size="sm" disabled={!note.trim()}>Add note</Button></div>
              </form>
            )}
            {o.notes.length > 0 && <ul className="mb-5 space-y-2">{o.notes.map((n: any) => <li key={n.id} className="rounded-lg bg-surface-2 px-3 py-2 text-sm"><p>{n.body}</p><p className="mt-1 text-xs text-muted">{n.author} · {dateTime(n.createdAt)}{n.internal ? " · internal" : " · visible to customer"}</p></li>)}</ul>}
            <Timeline items={[...o.events].reverse().map((e: any) => ({ at: e.createdAt, title: ORDER_LABELS[e.status] ?? title(e.status), body: e.note, actor: e.actor, tone: ["cancelled", "failed"].includes(e.status) ? "red" : "brand" }))} />
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Customer">
            {o.customer ? <>
              <Link to={`/customers/${o.customer.id}`} className="font-bold hover:text-brand">{o.customer.name}</Link>
              <p className="text-sm text-muted">{o.customer.email}</p><p className="text-sm text-muted">{o.customer.phone}</p>
              <p className="mt-2 text-xs text-muted">{o.customer._count.orders} orders in total</p>
              {o.customer.blocked && <Badge tone="red" className="mt-2">Blocked customer</Badge>}
            </> : <p className="text-sm text-muted">Guest checkout</p>}
          </Card>
          <Card title="Delivery address" actions={manage && ORDER_FLOW.indexOf(o.status) < ORDER_FLOW.indexOf("shipped") && !["cancelled", "failed"].includes(o.status) && <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setAddrOpen(true)}>Edit</Button>}>
            <p className="flex gap-2 text-sm"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" /><span><b>{o.address.name}</b><br />{o.address.line}<br />{o.address.city}, {o.address.state} {o.address.pin}<br /><span className="text-muted">{o.address.phone}</span></span></p>
          </Card>
          <Card title="Shipment">
            {o.shipments.length === 0 ? <p className="text-sm text-muted">A label is created when the order is packed.</p> : o.shipments.map((s: any) => (
              <div key={s.id} className="mb-3 last:mb-0">
                <div className="flex items-center justify-between"><Link to={`/shipping/shipments/${s.id}`} className="flex items-center gap-1.5 font-semibold hover:text-brand"><Truck className="size-4" />{s.courier?.name ?? "Courier"}</Link><Badge status={s.status} /></div>
                <p className="mt-1 text-sm text-muted">{s.type === "return" ? "Return · " : ""}AWB {s.awb}</p>
                {s.exception && <p className="mt-1 text-xs text-red-600">{s.exception}</p>}
                {s.courier && <a className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand" href={s.courier.tracking.replace("{awb}", s.awb)} target="_blank" rel="noreferrer">Courier tracking page <ExternalLink className="size-3" /></a>}
              </div>
            ))}
          </Card>
          {o.returns.length > 0 && <Card title="Returns">{o.returns.map((r: any) => <Link key={r.id} to={`/returns/${r.id}`} className="flex items-center justify-between rounded-md py-1.5 text-sm hover:text-brand"><span><b>{r.number}</b> · {title(r.type)}</span><Badge status={r.status}>{RETURN_LABELS[r.status]}</Badge></Link>)}</Card>}
          <Card title="Details"><DL items={[["Invoice", o.invoice?.number], ["Channel", title(o.channel)], ["Coupon", o.couponCode ? <span className="inline-flex items-center gap-1"><Tag className="size-3.5" />{o.couponCode}</span> : null], ["Last update", dateTime(o.updatedAt)]]} /></Card>
        </div>
      </div>

      <ConfirmDialog open={cancelOpen} onClose={() => setCancelOpen(false)} title={`Cancel ${o.number}?`} danger confirmLabel="Cancel order" loading={busy}
        body={`Reserved stock goes back on sale.${["paid", "partially_refunded"].includes(o.paymentStatus) ? ` A refund of ${inr(o.refundable)} will be created for finance to process.` : ""}`}
        onConfirm={async () => { if (!reason.trim()) return; if (await move("cancelled", { reason })) setCancelOpen(false); }}>
        <Field label="Reason" required className="mt-3" error={!reason.trim() ? "Give a reason the customer will see" : undefined}><Input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Item damaged in warehouse" /></Field>
      </ConfirmDialog>
      {refundOpen && <RefundModal order={o} onClose={() => setRefundOpen(false)} />}
      {addrOpen && <AddressModal order={o} onClose={() => setAddrOpen(false)} />}
    </>
  );
}

function RefundModal({ order, onClose }: { order: any; onClose: () => void }) {
  const [amount, setAmount] = useState(String(order.refundable)); const [reason, setReason] = useState(""); const [method, setMethod] = useState("original"); const [complete, setComplete] = useState(true);
  const [run, { isLoading }] = useAction(); const n = Number(amount);
  const err = !/^\d+$/.test(amount) || n <= 0 ? "Enter a whole rupee amount" : n > order.refundable ? `At most ${inr(order.refundable)}` : "";
  return (
    <Modal open onClose={onClose} title={`Refund ${order.number}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} disabled={!!err || reason.trim().length < 3} onClick={async () => { if (await run({ path: `/orders/${order.id}/refunds`, body: { amount: n, reason, method, complete } }, `Refund of ${inr(n)} ${complete ? "issued" : "created"}`)) onClose(); }}>Refund {err ? "" : inr(n)}</Button></>}>
      <div className="space-y-4">
        <Notice>No payment gateway is connected, so refunds are recorded here but no money moves.</Notice>
        <Field label="Amount" required error={amount ? err : undefined} hint={`Up to ${inr(order.refundable)}. Less than the full amount makes a partial refund.`}><Input prefix="₹" inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, ""))} /></Field>
        <Field label="Reason" required><Input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Late delivery goodwill" /></Field>
        <Field label="Refund to"><Select value={method} onChange={e => setMethod(e.target.value)} options={[{ value: "original", label: "Original payment method" }, { value: "bank", label: "Bank transfer" }, { value: "points", label: "Bloom points" }]} /></Field>
        <Toggle checked={complete} onChange={setComplete} label="Mark as completed now (otherwise it waits in Payments › Refunds)" />
      </div>
    </Modal>
  );
}

function AddressModal({ order, onClose }: { order: any; onClose: () => void }) {
  const [a, setA] = useState({ ...order.address }); const [run, { isLoading }] = useAction();
  const errs: Record<string, string> = {};
  if ((a.name ?? "").trim().length < 2) errs.name = "Required"; if (!/^\d{10}$/.test(a.phone ?? "")) errs.phone = "10-digit phone"; if ((a.line ?? "").trim().length < 5) errs.line = "Required"; if (!a.city) errs.city = "Required"; if (!a.state) errs.state = "Required"; if (!/^\d{6}$/.test(a.pin ?? "")) errs.pin = "6-digit PIN";
  const f = (k: string, label: string, half = true) => <Field label={label} error={errs[k]} className={half ? "" : "sm:col-span-2"}><Input value={a[k] ?? ""} invalid={!!errs[k]} onChange={e => setA({ ...a, [k]: e.target.value })} /></Field>;
  return (
    <Modal open onClose={onClose} title="Edit delivery address" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} disabled={Object.keys(errs).length > 0} onClick={async () => { if (await run({ path: `/orders/${order.id}`, method: "PATCH", body: { address: { name: a.name, phone: a.phone, line: a.line, city: a.city, state: a.state, pin: a.pin } } }, "Address updated")) onClose(); }}>Save address</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">{f("name", "Full name")}{f("phone", "Phone")}{f("line", "Address", false)}{f("city", "City")}{f("state", "State")}{f("pin", "PIN code")}</div>
    </Modal>
  );
}
