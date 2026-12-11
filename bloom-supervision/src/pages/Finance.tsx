import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { useAction, useCan } from "@/app/hooks";
import { Badge, Button, Card, DL, ErrorState, Field, Grid, Input, Modal, Notice, PageHeader, Select, Skeleton, Textarea } from "@/components/ui";
import { DataTable } from "@/components/data/DataTable";
import { StatCard } from "@/components/data/Charts";
import { Timeline } from "@/components/data/Timeline";
import { ORDER_LABELS, PAY_LABEL } from "@/lib/constants";
import { date, dateTime, inr, title } from "@/lib/format";

/* ================= shipping ================= */
const SHIP_TABS = [
  { key: "all", label: "All" }, { key: "waiting", label: "Awaiting pickup", params: { status: "created,pickup_scheduled" } },
  { key: "moving", label: "In transit", params: { status: "picked_up,in_transit,out_for_delivery" } }, { key: "delivered", label: "Delivered", params: { status: "delivered" } },
];
export function Shipments({ mode }: { mode?: "exceptions" | "returns" }) {
  const { data: couriers } = useGetQuery({ path: "/couriers", params: { pageSize: 50 } });
  return (
    <>
      <PageHeader title={mode === "exceptions" ? "Delivery exceptions" : mode === "returns" ? "Return shipments" : "Shipments"}
        subtitle={mode === "exceptions" ? "Failed attempts, held parcels and returns to origin that need someone to act." : mode === "returns" ? "Reverse pickups for approved returns." : "Every parcel handed to a courier."} />
      <Notice>Couriers aren't connected in this demo, so tracking only changes when staff update it.</Notice>
      <div className="mt-4" />
      <DataTable path="/shipments" defaultSort="updatedAt" rowHref={s => `/shipping/shipments/${s.id}`} searchPlaceholder="AWB or order number"
        baseParams={mode === "exceptions" ? { status: "exception,failed,rto" } : mode === "returns" ? { type: "return" } : { type: "forward" }}
        tabs={mode ? undefined : SHIP_TABS}
        filters={[{ key: "courierId", label: "Courier", type: "select", options: (couriers?.data ?? []).map((c: any) => ({ value: c.id, label: c.name })) }]}
        columns={[
          { key: "awb", label: "AWB", render: s => <Link to={`/shipping/shipments/${s.id}`} className="font-mono text-xs font-semibold hover:text-brand">{s.awb}</Link> },
          { key: "order", label: "Order", render: s => <Link to={`/orders/${s.order.id}`} className="hover:text-brand">{s.order.number}</Link>, value: s => s.order.number },
          { key: "to", label: "Destination", render: s => <span>{s.order.address.city}<span className="block text-xs text-muted">{s.order.address.pin}</span></span>, value: s => s.order.address.city },
          { key: "courier", label: "Courier", render: s => s.courier?.name, value: s => s.courier?.name },
          { key: "status", label: "Status", render: s => <span><Badge status={s.status} />{s.exception && <span className="mt-0.5 block max-w-[220px] truncate text-xs text-red-600">{s.exception}</span>}</span> },
          { key: "cod", label: "Payment", render: s => (s.order.paymentMethod === "cod" ? `COD ${inr(s.order.total)}` : "Prepaid") },
          { key: "updatedAt", label: "Updated", sort: "updatedAt", render: s => <span className="text-muted">{dateTime(s.updatedAt)}</span> },
        ]} />
    </>
  );
}

export function ShipmentDetail() {
  const { id } = useParams(); const can = useCan(); const manage = can("shipping:manage");
  const { data: s, isLoading, error, refetch } = useGetQuery({ path: `/shipments/${id}` });
  const [run, { isLoading: busy }] = useAction(); const [pickup, setPickup] = useState(false); const [update, setUpdate] = useState(false);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !s) return <Skeleton className="h-72" />;
  const early = ["created", "pickup_scheduled"].includes(s.status); const done = ["delivered", "rto"].includes(s.status) || (s.type === "return" && s.status === "delivered");
  return (
    <>
      <PageHeader back={{ to: s.type === "return" ? "/shipping/returns" : "/shipping/shipments", label: "Shipments" }} title={<span className="flex items-center gap-2 font-mono">{s.awb}<Badge status={s.status} /></span>}
        subtitle={`${s.type === "return" ? "Return pickup" : "Shipment"} for order ${s.order.number} · ${s.courier?.name}`}
        actions={<>{s.trackingUrl && <Button icon={<ExternalLink className="size-4" />} onClick={() => window.open(s.trackingUrl, "_blank", "noopener")}>Courier tracking</Button>}
          {s.type === "forward" && <Button onClick={() => window.open(`/print/label/${s.order.id}`, "_blank")}>Print label</Button>}
          {manage && early && <Button onClick={() => setPickup(true)}>Schedule pickup</Button>}
          {manage && !done && <Button variant="primary" onClick={() => setUpdate(true)}>Update status</Button>}</>} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Tracking" className="xl:col-span-2">{s.events.length ? <Timeline items={s.events.slice().reverse().map((e: any) => ({ at: e.at, title: title(e.status), body: [e.location, e.note].filter(Boolean).join(" · "), tone: ["exception", "failed", "rto"].includes(e.status) ? "red" : undefined }))} /> : <p className="text-sm text-muted">No tracking events yet.</p>}</Card>
        <div className="space-y-4">
          <Card title="Parcel"><DL items={[["Courier", s.courier?.name], ["Weight", `${(s.weightGrams / 1000).toFixed(2)} kg`], ["Boxes", s.boxes], ["Pickup", s.pickupAt ? dateTime(s.pickupAt) : "Not booked"], ["Attempts", s.attempts], ["Created", dateTime(s.createdAt)]]} /></Card>
          <Card title="Deliver to"><p className="text-sm"><b>{s.order.address.name}</b><br />{s.order.address.line}<br />{s.order.address.city}, {s.order.address.state} {s.order.address.pin}<br />{s.order.address.phone}</p>
            <p className="mt-2 text-sm">Order <Link to={`/orders/${s.order.id}`} className="font-semibold hover:text-brand">{s.order.number}</Link> · {s.order.paymentMethod === "cod" ? `collect ${inr(s.order.total)}` : "prepaid"}</p></Card>
        </div>
      </div>
      {pickup && <PickupModal id={s.id} onClose={() => setPickup(false)} />}
      {update && <ShipUpdateModal s={s} busy={busy} onClose={() => setUpdate(false)} onSave={async (b: any) => { if (await run({ path: `/shipments/${s.id}/update`, body: b }, "Shipment updated")) setUpdate(false); }} />}
    </>
  );
}
function PickupModal({ id, onClose }: { id: number; onClose: () => void }) {
  const tomorrow = new Date(Date.now() + 864e5); tomorrow.setHours(11, 0, 0, 0);
  const [at, setAt] = useState(new Date(+tomorrow - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 16)); const [run, { isLoading }] = useAction();
  return (
    <Modal open onClose={onClose} title="Schedule pickup" size="sm" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} onClick={async () => { if (await run({ path: `/shipments/${id}/pickup`, body: { at: new Date(at).toISOString() } }, "Pickup scheduled")) onClose(); }}>Schedule</Button></>}>
      <Field label="Pickup time" hint="Recorded only: the courier isn't notified in this demo."><Input type="datetime-local" value={at} onChange={e => setAt(e.target.value)} /></Field>
    </Modal>
  );
}
function ShipUpdateModal({ s, busy, onClose, onSave }: { s: any; busy: boolean; onClose: () => void; onSave: (b: any) => void }) {
  const [status, setStatus] = useState("in_transit"); const [note, setNote] = useState(""); const [location, setLocation] = useState("");
  return (
    <Modal open onClose={onClose} title={`Update ${s.awb}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={note.trim().length < 3} onClick={() => onSave({ status, note: note.trim(), location: location || undefined })}>Save update</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What happened"><Select value={status} onChange={e => setStatus(e.target.value)} options={[{ value: "in_transit", label: "Moving normally" }, { value: "delivered", label: "Delivered" }, { value: "failed", label: "Delivery attempt failed" }, { value: "exception", label: "Held / exception" }, { value: "rto", label: "Returning to origin (RTO)" }]} /></Field>
        <Field label="Location"><Input value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Pune hub" /></Field>
        <Field label="Note" required className="sm:col-span-2"><Textarea value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Customer not reachable, will retry tomorrow" /></Field>
      </div>
      {status === "delivered" && s.type === "forward" && <div className="mt-3"><Notice>This also marks the order delivered{s.order.paymentMethod === "cod" ? " and the COD payment collected" : ""}.</Notice></div>}
    </Modal>
  );
}

/* ================= payments ================= */
export function Transactions() {
  return (
    <>
      <PageHeader title="Transactions" subtitle="Payments and refunds recorded against orders." />
      <Notice>No payment gateway is connected: these records come from the demo orders, not from Razorpay, Stripe or PayU.</Notice>
      <div className="mt-4" />
      <DataTable path="/payments/transactions" defaultSort="createdAt" exportPath="/payments/transactions/export" exportName="bloom-transactions.csv" searchPlaceholder="Reference or order number"
        tabs={[{ key: "all", label: "All" }, { key: "success", label: "Successful", params: { status: "success" } }, { key: "failed", label: "Failed", params: { status: "failed" } }, { key: "refunds", label: "Refunds", params: { type: "refund" } }]}
        filters={[{ key: "method", label: "Method", type: "select", options: Object.entries(PAY_LABEL).map(([value, label]) => ({ value, label })) }, { key: "when", label: "Date", type: "date-range" }]}
        summary={r => { const ok = (r.sums ?? []).filter((x: any) => x.status === "success"); const pay = ok.filter((x: any) => x.type !== "refund").reduce((s: number, x: any) => s + (x._sum.amount ?? 0), 0); const ref = ok.filter((x: any) => x.type === "refund").reduce((s: number, x: any) => s + (x._sum.amount ?? 0), 0); return <div className="flex flex-wrap gap-6 text-sm"><span><b className="tabular">{inr(pay)}</b> <span className="text-muted">collected</span></span><span><b className="tabular">{inr(ref)}</b> <span className="text-muted">refunded</span></span><span><b className="tabular">{inr(pay - ref)}</b> <span className="text-muted">net</span></span></div>; }}
        columns={[
          { key: "ref", label: "Reference", render: t => <span className="font-mono text-xs">{t.ref}</span> },
          { key: "order", label: "Order", render: t => <span><Link to={`/orders/${t.order.id}`} className="font-semibold hover:text-brand">{t.order.number}</Link><span className="block text-xs text-muted">{t.order.customer?.name}</span></span>, value: t => t.order.number },
          { key: "type", label: "Type", render: t => <Badge tone={t.type === "refund" ? "amber" : "gray"}>{title(t.type)}</Badge> },
          { key: "method", label: "Method", render: t => `${PAY_LABEL[t.method] ?? t.method} · ${title(t.gateway)}` },
          { key: "status", label: "Status", render: t => <Badge status={t.status} /> },
          { key: "createdAt", label: "Date", sort: "createdAt", render: t => <span className="text-muted">{dateTime(t.createdAt)}</span> },
          { key: "amount", label: "Amount", sort: "amount", align: "right", render: t => <b className={t.type === "refund" ? "text-amber-600" : ""}>{t.type === "refund" ? "−" : ""}{inr(t.amount)}</b> },
        ]} />
    </>
  );
}

export function Refunds() {
  const can = useCan(); const [run] = useAction();
  return (
    <>
      <PageHeader title="Refunds" subtitle="Refunds move from pending to processing to completed. Completing one issues a credit note." />
      <DataTable path="/refunds" defaultSort="createdAt" searchPlaceholder="Refund, order or reason"
        tabs={[{ key: "pending", label: "To process", params: { status: "pending,processing" } }, { key: "completed", label: "Completed", params: { status: "completed" } }, { key: "failed", label: "Failed", params: { status: "failed" } }, { key: "all", label: "All" }]}
        filters={[{ key: "partial", label: "Amount", type: "select", options: [{ value: "true", label: "Partial refunds" }, { value: "false", label: "Full refunds" }] }]}
        columns={[
          { key: "number", label: "Refund", render: r => <span><b>{r.number}</b><span className="block text-xs text-muted">{r.reason}</span></span> },
          { key: "order", label: "Order", render: r => <span><Link to={`/orders/${r.order.id}`} className="hover:text-brand">{r.order.number}</Link><span className="block text-xs text-muted">{r.order.customer?.name}</span></span>, value: r => r.order.number },
          { key: "method", label: "Refund to", render: r => title(r.method) },
          { key: "status", label: "Status", render: r => <Badge status={r.status} /> },
          { key: "createdAt", label: "Raised", sort: "createdAt", render: r => <span className="text-muted">{dateTime(r.createdAt)}</span> },
          { key: "amount", label: "Amount", sort: "amount", align: "right", render: r => <span><b>{inr(r.amount)}</b>{r.partial && <span className="block text-xs text-muted">partial</span>}</span> },
          ...(can("payments:manage") ? [{ key: "_a", label: "", hideable: false, align: "right" as const, render: (r: any) => <span className="flex justify-end gap-1">{r.next.includes("processing") && <Button size="sm" onClick={() => run({ path: `/refunds/${r.id}/status`, body: { status: "processing" } }, `${r.number} processing`)}>Process</Button>}{r.next.includes("completed") && <Button size="sm" variant="primary" onClick={() => run({ path: `/refunds/${r.id}/status`, body: { status: "completed" } }, `${r.number} completed`)}>Complete</Button>}{r.next.includes("failed") && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => run({ path: `/refunds/${r.id}/status`, body: { status: "failed" } }, `${r.number} marked failed`)}>Fail</Button>}</span> }] : []),
        ]} />
    </>
  );
}

export function Cod() {
  return (
    <>
      <PageHeader title="Cash on delivery" subtitle="Cash couriers collect at the door, and when they pay it back to you." />
      <DataTable path="/payments/cod" defaultSort="placedAt" rowHref={o => `/orders/${o.id}`}
        tabs={[{ key: "all", label: "All" }, { key: "pending", label: "To collect", params: { status: "pending" } }, { key: "collected", label: "Collected, not remitted", params: { status: "collected" } }, { key: "remitted", label: "Remitted", params: { status: "remitted" } }]}
        summary={r => <div className="flex flex-wrap gap-6 text-sm"><span><b className="tabular">{inr(r.summary.toCollect)}</b> <span className="text-muted">to collect</span></span><span><b className="tabular text-amber-600">{inr(r.summary.collected)}</b> <span className="text-muted">held by couriers</span></span><span><b className="tabular">{inr(r.summary.remitted)}</b> <span className="text-muted">remitted</span></span></div>}
        columns={[
          { key: "number", label: "Order", render: o => <Link to={`/orders/${o.id}`} className="font-semibold hover:text-brand">{o.number}</Link> },
          { key: "customer", label: "Customer" },
          { key: "status", label: "Order status", render: o => <Badge status={o.status}>{ORDER_LABELS[o.status]}</Badge> },
          { key: "courier", label: "Courier", render: o => o.courier ?? "–" },
          { key: "paymentStatus", label: "Cash", render: o => <Badge status={o.paymentStatus === "pending" ? "pending" : o.paymentStatus === "paid" ? "processing" : "completed"}>{o.paymentStatus === "pending" ? "To collect" : o.paymentStatus === "paid" ? "Collected" : "Remitted"}</Badge> },
          { key: "placedAt", label: "Placed", sort: "placedAt", render: o => <span className="text-muted">{date(o.placedAt)}</span> },
          { key: "total", label: "Amount", sort: "total", align: "right", render: o => inr(o.total) },
        ]} />
    </>
  );
}

export function Invoices() {
  return (
    <>
      <PageHeader title="Invoices" subtitle="GST tax invoices issued for orders." />
      <DataTable path="/payments/invoices" defaultSort="createdAt" searchPlaceholder="Invoice or order number" columns={[
        { key: "number", label: "Invoice", render: i => <b>{i.number}</b> },
        { key: "order", label: "Order", render: i => <span><Link to={`/orders/${i.order.id}`} className="hover:text-brand">{i.order.number}</Link><span className="block text-xs text-muted">{i.order.customer?.name}</span></span>, value: i => i.order.number },
        { key: "createdAt", label: "Issued", sort: "createdAt", render: i => date(i.createdAt) },
        { key: "tax", label: "GST", align: "right", render: i => inr(i.tax) },
        { key: "amount", label: "Amount", sort: "amount", align: "right", render: i => <b>{inr(i.amount)}</b> },
        { key: "_p", label: "", hideable: false, align: "right", render: i => <Button size="sm" variant="ghost" onClick={() => window.open(`/print/invoice/${i.order.id}`, "_blank")}>View</Button> },
      ]} />
    </>
  );
}
export function CreditNotes() {
  return (
    <>
      <PageHeader title="Credit notes" subtitle="Issued automatically when a refund completes." />
      <DataTable path="/payments/credit-notes" defaultSort="createdAt" searchPlaceholder="Credit note or refund number" columns={[
        { key: "number", label: "Credit note", render: c => <b>{c.number}</b> },
        { key: "refund", label: "Refund", render: c => c.refund?.number, value: c => c.refund?.number },
        { key: "order", label: "Order", render: c => c.refund?.order ? <Link to={`/orders/${c.refund.order.id}`} className="hover:text-brand">{c.refund.order.number}</Link> : "–", value: c => c.refund?.order?.number },
        { key: "createdAt", label: "Issued", sort: "createdAt", render: c => date(c.createdAt) },
        { key: "amount", label: "Amount", sort: "amount", align: "right", render: c => <b>{inr(c.amount)}</b> },
      ]} />
    </>
  );
}
export function Settlements() {
  const { data } = useGetQuery({ path: "/payments/settlements" });
  return (
    <>
      <PageHeader title="Settlements" subtitle="What each gateway should pay out per week, after refunds and fees." />
      <Notice tone="warn">{data?.note ?? "Estimated figures."}</Notice>
      <div className="mt-4" />
      <DataTable path="/payments/settlements" clientSide defaultSort="week" rowKey={r => r.id}
        columns={[
          { key: "week", label: "Week of", render: r => date(r.week) },
          { key: "gateway", label: "Gateway", render: r => (r.gateway === "cod" ? "COD remittance" : title(r.gateway)) },
          { key: "count", label: "Transactions", align: "right" },
          { key: "payments", label: "Payments", align: "right", render: r => inr(r.payments) },
          { key: "refunds", label: "Refunds", align: "right", render: r => (r.refunds ? `−${inr(r.refunds)}` : "–") },
          { key: "fees", label: "Fees (est.)", align: "right", render: r => `−${inr(r.fees)}` },
          { key: "net", label: "Net payout", align: "right", render: r => <b>{inr(r.net)}</b> },
          { key: "status", label: "Status", render: r => <Badge status={r.status === "settled" ? "completed" : "pending"}>{title(r.status)}</Badge> },
        ]} />
    </>
  );
}
export function Tax() {
  const { data, isLoading } = useGetQuery({ path: "/payments/tax" });
  const rows = data?.data ?? []; const sum = (k: string) => rows.reduce((s: number, r: any) => s + r[k], 0);
  return (
    <>
      <PageHeader title="GST summary" subtitle={data?.homeState ? `Tax collected by month and rate. The store's GSTIN is registered in ${data.homeState}: sales there are CGST + SGST, elsewhere IGST.` : "Tax collected by month and rate. Add the store's GSTIN in Settings › General to split CGST + SGST from IGST."} actions={<Button to="/reports/tax">Tax report</Button>} />
      <Grid cols={4}>
        <StatCard label="Taxable value" loading={isLoading} value={inr(sum("taxable"))} /><StatCard label="CGST" loading={isLoading} value={inr(sum("cgst"))} /><StatCard label="SGST" loading={isLoading} value={inr(sum("sgst"))} /><StatCard label="IGST" loading={isLoading} value={inr(sum("igst"))} />
      </Grid>
      <div className="mt-4" />
      <DataTable path="/payments/tax" clientSide defaultSort="month" rowKey={r => r.id} columns={[
        { key: "month", label: "Month" }, { key: "rate", label: "Rate", align: "right", render: r => `${r.rate}%` },
        { key: "taxable", label: "Taxable value", align: "right", render: r => inr(r.taxable) }, { key: "cgst", label: "CGST", align: "right", render: r => inr(r.cgst) },
        { key: "sgst", label: "SGST", align: "right", render: r => inr(r.sgst) }, { key: "igst", label: "IGST", align: "right", render: r => inr(r.igst) },
        { key: "total", label: "Total GST", align: "right", render: r => <b>{inr(r.total)}</b> },
      ]} />
    </>
  );
}
