import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download, Plus, Table2, BarChart3 } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { download, useAction, useCan, useToast } from "@/app/hooks";
import { Badge, Button, Card, DL, ErrorState, Field, Grid, Input, Modal, Notice, PageHeader, Select, Skeleton } from "@/components/ui";
import { DataTable } from "@/components/data/DataTable";
import { ResourceForm } from "@/components/data/Resource";
import { RangePicker, useRange } from "@/components/data/RangePicker";
import { StatCard, TrendChart } from "@/components/data/Charts";
import { suppliersCfg, vendorsCfg } from "@/pages/resources";
import { ORDER_LABELS } from "@/lib/constants";
import { ago, date, dateTime, inr, num, title } from "@/lib/format";
import { NotFound } from "@/pages/misc";

/* ================= marketing ================= */
export function Loyalty() {
  return (
    <>
      <PageHeader title="Loyalty points" subtitle="Bloom points earned on delivered orders and redeemed at checkout (1 point = ₹1)." actions={<Button to="/settings/checkout">Points rules</Button>} />
      <DataTable path="/loyalty" defaultSort="createdAt" searchPlaceholder="Customer, reason or order"
        summary={r => <div className="flex flex-wrap gap-6 text-sm"><span><b className="tabular">{num(r.summary.issued)}</b> <span className="text-muted">issued</span></span><span><b className="tabular">{num(r.summary.redeemed)}</b> <span className="text-muted">redeemed</span></span><span><b className="tabular">{num(r.summary.outstanding)}</b> <span className="text-muted">outstanding (a liability of {inr(r.summary.outstanding)})</span></span></div>}
        columns={[
          { key: "customer", label: "Customer", render: e => <Link to={`/customers/${e.customer.id}`} className="font-semibold hover:text-brand">{e.customer.name}</Link>, value: e => e.customer.name },
          { key: "reason", label: "Reason", render: e => <span>{e.reason}{e.ref && <span className="block text-xs text-muted">{e.ref}</span>}</span> },
          { key: "points", label: "Points", sort: "points", align: "right", render: e => <b className={e.points > 0 ? "text-emerald-600" : "text-red-600"}>{e.points > 0 ? "+" : ""}{num(e.points)}</b> },
          { key: "createdAt", label: "Date", sort: "createdAt", render: e => <span className="text-muted">{dateTime(e.createdAt)}</span> },
        ]} />
    </>
  );
}
export function AbandonedCarts() {
  const can = useCan(); const [run] = useAction();
  return (
    <>
      <PageHeader title="Abandoned carts" subtitle="Shoppers who added items but didn't check out." />
      <Notice>Reminder emails are simulated: the email provider isn't connected.</Notice>
      <div className="mt-4" />
      <DataTable path="/abandoned-carts" defaultSort="createdAt" searchPlaceholder="Email"
        tabs={[{ key: "open", label: "Not recovered", params: { status: "open" } }, { key: "recovered", label: "Recovered", params: { status: "recovered" } }, { key: "all", label: "All" }]}
        summary={r => <div className="flex flex-wrap gap-6 text-sm"><span><b className="tabular">{num(r.summary.carts)}</b> <span className="text-muted">carts worth {inr(r.summary.value)}</span></span><span><b className="tabular">{r.summary.carts ? Math.round((r.summary.recovered / r.summary.carts) * 100) : 0}%</b> <span className="text-muted">recovered ({inr(r.summary.recoveredValue)})</span></span></div>}
        columns={[
          { key: "email", label: "Shopper", render: a => <span><b>{a.email}</b>{a.customerId && <Link to={`/customers/${a.customerId}`} className="block text-xs text-brand">View customer</Link>}</span> },
          { key: "items", label: "Items", render: a => <span className="block max-w-sm truncate text-[13px] text-muted">{a.items.map((i: any) => `${i.qty}× ${i.name}`).join(", ")}</span> },
          { key: "value", label: "Value", sort: "value", align: "right", render: a => inr(a.value) },
          { key: "createdAt", label: "Abandoned", sort: "createdAt", render: a => <span className="text-muted">{ago(a.createdAt)}</span> },
          { key: "state", label: "Status", render: a => (a.recovered ? <Badge status="completed">Recovered</Badge> : a.remindedAt ? <Badge tone="blue">Reminded {ago(a.remindedAt)}</Badge> : <Badge>Open</Badge>) },
          ...(can("marketing:manage") ? [{ key: "_a", label: "", hideable: false, align: "right" as const, render: (a: any) => !a.recovered && <Button size="sm" onClick={() => run({ path: `/abandoned-carts/${a.id}/remind` })}>Send reminder</Button> }] : []),
        ]} />
    </>
  );
}

/* ================= reports ================= */
const REPORT_NAMES: Record<string, string> = { sales: "Sales", revenue: "Revenue", orders: "Orders", products: "Products", inventory: "Inventory", customers: "Customers", payments: "Payments", tax: "Tax", shipping: "Shipping", returns: "Returns", "profit-loss": "Profit & loss" };
export function Report() {
  const { kind = "" } = useParams(); const r = useRange("90d"); const toast = useToast(); const [view, setView] = useState<"chart" | "table">("chart");
  const { data, isLoading, isFetching, error, refetch } = useGetQuery({ path: `/reports/${kind}`, params: r.params }, { skip: !REPORT_NAMES[kind] });
  if (!REPORT_NAMES[kind]) return <NotFound />;
  const fmt = (c: any, v: any) => (c.money ? inr(v) : typeof v === "number" ? num(v) : v);
  const showChart = !!data?.chart && view === "chart" && data.rows.length > 0;
  return (
    <>
      <PageHeader title={`${REPORT_NAMES[kind]} report`} subtitle={data ? `${data.title} · ${date(data.from)} to ${date(data.to)}` : " "}
        actions={<>{kind !== "inventory" && <RangePicker def="90d" />}<Button icon={<Download className="size-4" />} onClick={() => download(`/reports/${kind}`, { ...r.params, format: "csv" }, `bloom-${kind}-report.csv`).catch(() => toast.error("Export failed"))}>CSV</Button></>} />
      {error ? <Card><ErrorState error={error} retry={refetch} /></Card> : isLoading ? <Skeleton className="h-96" /> : (
        <div className={isFetching ? "opacity-60 transition-opacity" : ""}>
          {data.summary && <div className="mb-4">{data.summary.note && <Notice tone="warn">{data.summary.note}</Notice>}<Grid cols={4} className="mt-4">{Object.entries(data.summary).filter(([k]) => k !== "note").map(([k, v]) => <StatCard key={k} label={title(k)} value={typeof v === "number" ? num(v) : String(v)} />)}</Grid></div>}
          {data.chart && data.rows.length > 0 && (
            <div className="mb-3 flex justify-end gap-1" role="group" aria-label="View">
              <Button size="sm" variant={view === "chart" ? "primary" : "ghost"} icon={<BarChart3 className="size-3.5" />} onClick={() => setView("chart")} aria-pressed={view === "chart"}>Chart</Button>
              <Button size="sm" variant={view === "table" ? "primary" : "ghost"} icon={<Table2 className="size-3.5" />} onClick={() => setView("table")} aria-pressed={view === "table"}>Table</Button>
            </div>
          )}
          {showChart && <Card className="mb-4"><TrendChart data={data.rows.slice(0, 40)} x={data.chart.x} y={data.chart.y} money={data.columns.find((c: any) => c.key === data.chart.y[0])?.money} kind={["date", "month"].includes(data.chart.x) ? "area" : "bar"} labels={Object.fromEntries(data.columns.map((c: any) => [c.key, c.label]))} /></Card>}
          {(view === "table" || !showChart) && (
            <Card padded={false}>
              {data.rows.length === 0 ? <p className="p-8 text-center text-sm text-muted">No data in this period.</p> : (
                <div className="overflow-x-auto"><table className="w-full text-sm">
                  <thead><tr className="border-b border-line text-left text-xs font-semibold uppercase text-muted">{data.columns.map((c: any, i: number) => <th key={c.key} className={`px-4 py-2.5 ${i ? "text-right" : ""}`}>{c.label}</th>)}</tr></thead>
                  <tbody>{data.rows.map((row: any, ri: number) => <tr key={ri} className={`border-b border-line last:border-0 ${kind === "profit-loss" && ["Net revenue", "Gross profit"].includes(row.line) ? "font-bold" : ""}`}>{data.columns.map((c: any, i: number) => <td key={c.key} className={`px-4 py-2.5 ${i ? "text-right tabular" : ""}`}>{fmt(c, row[c.key])}</td>)}</tr>)}</tbody>
                </table></div>
              )}
            </Card>
          )}
          {showChart && view === "chart" && <p className="mt-2 text-xs text-muted">Switch to Table to see every row and exact figures.</p>}
        </div>
      )}
    </>
  );
}

/* ================= suppliers ================= */
export function SupplierDetail() {
  const { id } = useParams(); const can = useCan(); const manage = can("suppliers:manage");
  const { data: s, isLoading, error, refetch } = useGetQuery({ path: `/suppliers/${id}` });
  const [editing, setEditing] = useState(false); const [paying, setPaying] = useState(false);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !s) return <Skeleton className="h-72" />;
  return (
    <>
      <PageHeader back={{ to: "/suppliers", label: "Suppliers" }} title={<span className="flex items-center gap-2">{s.name}<Badge status={s.active ? "active" : "inactive"} /></span>} subtitle={`${s.terms} · ${s.poCount} purchase order(s)`}
        actions={manage && <><Button onClick={() => setPaying(true)}>Record payment</Button><Button to="/inventory/purchase-orders/new" icon={<Plus className="size-4" />}>Purchase order</Button><Button variant="primary" onClick={() => setEditing(true)}>Edit</Button></>} />
      <Grid cols={3}><StatCard label="Billed (received POs)" value={inr(s.billed)} /><StatCard label="Paid" value={inr(s.paid)} /><StatCard label="Amount due" value={inr(s.due)} /></Grid>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Purchase orders" padded={false}><DataTable path="/purchase-orders" urlState={false} baseParams={{ supplierId: s.id }} defaultSort="createdAt" pageSize={10} rowHref={p => `/inventory/purchase-orders/${p.id}`} columns={[
            { key: "number", label: "PO", render: p => <Link to={`/inventory/purchase-orders/${p.id}`} className="font-semibold hover:text-brand">{p.number}</Link> },
            { key: "status", label: "Status", render: p => <Badge status={p.status === "received" ? "completed" : p.status}>{title(p.status)}</Badge> },
            { key: "createdAt", label: "Created", render: p => date(p.createdAt) }, { key: "total", label: "Total", align: "right", render: p => inr(p.total) },
          ]} /></Card>
          <Card title="Payments" padded={false}><DataTable path="/supplier-payments" urlState={false} baseParams={{ supplierId: s.id }} defaultSort="createdAt" pageSize={10} columns={[
            { key: "createdAt", label: "Date", render: p => date(p.createdAt) }, { key: "method", label: "Method" }, { key: "ref", label: "Reference", render: p => p.ref ?? "–" }, { key: "poNumber", label: "PO", render: p => p.poNumber ?? "–" }, { key: "amount", label: "Amount", align: "right", render: p => <b>{inr(p.amount)}</b> },
          ]} /></Card>
        </div>
        <Card title="Contact"><DL items={[["Contact", s.contact], ["Email", s.email], ["Phone", s.phone], ["GSTIN", s.gstin], ["Address", s.address]]} /></Card>
      </div>
      {editing && <ResourceForm cfg={suppliersCfg} editing={s} onClose={() => setEditing(false)} />}
      {paying && <SupplierPaymentModal supplierId={s.id} due={s.due} onClose={() => setPaying(false)} />}
    </>
  );
}
function SupplierPaymentModal({ supplierId, due, onClose }: { supplierId?: number; due?: number; onClose: () => void }) {
  const { data: sup } = useGetQuery({ path: "/suppliers", params: { pageSize: 200 } }, { skip: !!supplierId });
  const [f, setF] = useState({ supplierId: supplierId ? String(supplierId) : "", amount: due ? String(due) : "", method: "NEFT", ref: "", poNumber: "" }); const [run, { isLoading }] = useAction();
  return (
    <Modal open onClose={onClose} title="Record supplier payment" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} disabled={!f.supplierId || !(+f.amount > 0)} onClick={async () => { if (await run({ path: "/supplier-payments", body: { supplierId: +f.supplierId, amount: +f.amount, method: f.method, ref: f.ref || undefined, poNumber: f.poNumber || undefined } }, "Payment recorded")) onClose(); }}>Record payment</Button></>}>
      <p className="mb-3 text-sm text-muted">This records a payment you made outside Bloom. No money is moved.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {!supplierId && <Field label="Supplier" required className="sm:col-span-2"><Select value={f.supplierId} onChange={e => setF({ ...f, supplierId: e.target.value })} options={(sup?.data ?? []).map((s: any) => ({ value: s.id, label: `${s.name}${s.due ? ` (due ${inr(s.due)})` : ""}` }))} placeholder="Choose…" /></Field>}
        <Field label="Amount" required><Input prefix="₹" inputMode="numeric" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value.replace(/\D/g, "") })} /></Field>
        <Field label="Method"><Select value={f.method} onChange={e => setF({ ...f, method: e.target.value })} options={["NEFT", "RTGS", "UPI", "Cheque", "Cash"]} /></Field>
        <Field label="Reference / UTR"><Input value={f.ref} onChange={e => setF({ ...f, ref: e.target.value })} /></Field>
        <Field label="Against PO"><Input value={f.poNumber} onChange={e => setF({ ...f, poNumber: e.target.value.toUpperCase() })} placeholder="PO-…" /></Field>
      </div>
    </Modal>
  );
}
export function SupplierPayments() {
  const can = useCan(); const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader title="Supplier payments" subtitle="Payments made to suppliers against purchase orders." actions={can("suppliers:manage") && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>Record payment</Button>} />
      <DataTable path="/supplier-payments" defaultSort="createdAt" searchPlaceholder="Supplier, reference or PO" columns={[
        { key: "createdAt", label: "Date", sort: "createdAt", render: p => date(p.createdAt) },
        { key: "supplier", label: "Supplier", render: p => <Link to={`/suppliers/${p.supplierId}`} className="font-semibold hover:text-brand">{p.supplier.name}</Link>, value: p => p.supplier.name },
        { key: "method", label: "Method" }, { key: "ref", label: "Reference", render: p => p.ref ?? "–" }, { key: "poNumber", label: "PO", render: p => p.poNumber ?? "–" },
        { key: "amount", label: "Amount", sort: "amount", align: "right", render: p => <b>{inr(p.amount)}</b> },
      ]} />
      {open && <SupplierPaymentModal onClose={() => setOpen(false)} />}
    </>
  );
}

/* ================= vendors ================= */
export function VendorDetail() {
  const { id } = useParams(); const can = useCan(); const manage = can("vendors:manage");
  const { data: v, isLoading, error, refetch } = useGetQuery({ path: `/vendors/${id}` }); const [run, { isLoading: busy }] = useAction(); const [editing, setEditing] = useState(false);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !v) return <Skeleton className="h-72" />;
  const setStatus = (status: string) => run({ path: `/vendors/${v.id}`, method: "PATCH", body: { status } }, `Vendor ${status}`);
  return (
    <>
      <PageHeader back={{ to: "/vendors", label: "Vendors" }} title={<span className="flex items-center gap-2">{v.name}<Badge status={v.status} /></span>} subtitle={`${v.commission}% commission · joined ${date(v.createdAt)}`}
        actions={manage && <>{v.status !== "approved" && <Button variant="primary" loading={busy} onClick={() => setStatus("approved")}>Approve</Button>}{v.status === "approved" && <Button loading={busy} onClick={() => setStatus("suspended")}>Suspend</Button>}<Button onClick={() => setEditing(true)}>Edit</Button></>} />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Orders with this vendor's products" padded={false}><DataTable path={`/vendors/${v.id}/orders`} urlState={false} pageSize={10} columns={[
            { key: "order", label: "Order", render: i => <Link to={`/orders/${i.order.id}`} className="font-semibold hover:text-brand">{i.order.number}</Link>, value: i => i.order.number },
            { key: "name", label: "Item", render: i => <span>{i.qty}× {i.name}</span> },
            { key: "status", label: "Status", render: i => <Badge status={i.order.status}>{ORDER_LABELS[i.order.status]}</Badge> },
            { key: "gross", label: "Sale", align: "right", render: i => inr(i.gross) }, { key: "commission", label: "Commission", align: "right", render: i => inr(i.commission) },
          ]} /></Card>
          <Card title="Settlements" padded={false}><VendorSettlementsTable vendorId={v.id} /></Card>
        </div>
        <Card title="Details"><DL items={[["Email", v.email], ["Phone", v.phone], ["GSTIN", v.gstin], ["Products", <Link to={`/products?vendorId=${v.id}`} className="hover:text-brand">{v.productCount}</Link>], ["Payout account", v.payoutInfo]]} /></Card>
      </div>
      {editing && <ResourceForm cfg={vendorsCfg} editing={v} onClose={() => setEditing(false)} />}
    </>
  );
}
function VendorSettlementsTable({ vendorId }: { vendorId?: number }) {
  const can = useCan(); const [run] = useAction();
  return <DataTable path="/vendor-settlements" urlState={!vendorId} baseParams={vendorId ? { vendorId } : undefined} defaultSort="createdAt" pageSize={vendorId ? 10 : 20}
    tabs={vendorId ? undefined : [{ key: "all", label: "All" }, { key: "pending", label: "To pay", params: { status: "pending" } }, { key: "paid", label: "Paid", params: { status: "paid" } }]}
    columns={[
      ...(vendorId ? [] : [{ key: "vendor", label: "Vendor", render: (s: any) => <Link to={`/vendors/${s.vendorId}`} className="font-semibold hover:text-brand">{s.vendor.name}</Link>, value: (s: any) => s.vendor.name }]),
      { key: "period", label: "Period" }, { key: "gross", label: "Sales", align: "right", render: s => inr(s.gross) }, { key: "commission", label: "Commission", align: "right", render: s => `−${inr(s.commission)}` },
      { key: "payout", label: "Payout", sort: "payout", align: "right", render: s => <b>{inr(s.payout)}</b> },
      { key: "status", label: "Status", render: s => <Badge status={s.status === "paid" ? "completed" : "pending"}>{s.status === "paid" ? `Paid ${date(s.paidAt)}` : "To pay"}</Badge> },
      ...(can("vendors:manage") ? [{ key: "_a", label: "", hideable: false, align: "right" as const, render: (s: any) => s.status !== "paid" && <Button size="sm" onClick={() => run({ path: `/vendor-settlements/${s.id}/pay` }, "Marked as paid")}>Mark paid</Button> }] : []),
    ]} />;
}
export function VendorSettlements() {
  return (
    <>
      <PageHeader title="Vendor settlements" subtitle="Monthly payouts to marketplace vendors after commission." />
      <Notice>“Mark paid” records a payout made outside Bloom. No money is moved.</Notice>
      <div className="mt-4" />
      <VendorSettlementsTable />
    </>
  );
}
