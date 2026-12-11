import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeftRight, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { useAction, useCan, useToast } from "@/app/hooks";
import { Badge, Button, Card, DL, ErrorState, Field, IconButton, Input, Modal, Notice, PageHeader, Select, Skeleton, Textarea } from "@/components/ui";
import { DataTable } from "@/components/data/DataTable";
import { date, dateTime, inr, num, title } from "@/lib/format";

const useWarehouses = () => useGetQuery({ path: "/warehouses", params: { pageSize: 50 } }).data?.data ?? [];

export function Stock({ low }: { low?: boolean }) {
  const can = useCan(); const manage = can("inventory:manage"); const whs = useWarehouses();
  const [adjust, setAdjust] = useState<any>(null); const [transfer, setTransfer] = useState<any>(null);
  return (
    <>
      <PageHeader title={low ? "Low & out of stock" : "Stock levels"} subtitle={low ? "Variants at or below their low-stock threshold. Reorder with a purchase order." : "Available = on hand minus units reserved for open orders."}
        actions={<><Button to="/inventory/movements">Stock history</Button>{manage && <Button to="/inventory/purchase-orders/new" variant="primary" icon={<Plus className="size-4" />}>Purchase order</Button>}</>} />
      <DataTable path="/inventory/stock" defaultSort="available" rowKey={r => r.variantId} exportPath="/inventory/stock/export" exportName="bloom-stock.csv" searchPlaceholder="Product name or SKU"
        tabs={low ? [{ key: "low", label: "Low stock", params: { level: "low" } }, { key: "out", label: "Out of stock", params: { level: "out" } }] : [{ key: "all", label: "All" }, { key: "low", label: "Low", params: { level: "low" } }, { key: "out", label: "Out", params: { level: "out" } }]}
        filters={[{ key: "warehouseId", label: "Warehouse", type: "select", options: whs.map((w: any) => ({ value: w.id, label: `${w.code} · ${w.name}` })) }]}
        summary={r => <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm"><span><b className="tabular">{num(r.summary.skus)}</b> <span className="text-muted">variants</span></span><span><b className="tabular">{num(r.summary.units)}</b> <span className="text-muted">units on hand</span></span><span><b className="tabular">{num(r.summary.reserved)}</b> <span className="text-muted">reserved</span></span><span><b className="tabular">{inr(r.summary.value)}</b> <span className="text-muted">stock value at cost</span></span><span className="text-amber-600"><b>{r.summary.low}</b> low</span><span className="text-red-600"><b>{r.summary.out}</b> out</span></div>}
        columns={[
          { key: "product", label: "Product", render: r => <span className="flex items-center gap-3">{r.image ? <img src={r.image} alt="" className="size-9 rounded-md object-cover" /> : <span className="size-9 rounded-md bg-surface-2" />}<span><Link to={`/products/${r.productId}`} className="font-semibold hover:text-brand">{r.product}</Link><span className="block text-xs text-muted">{r.title}</span></span></span> },
          { key: "sku", label: "SKU", sort: "sku", render: r => <span className="font-mono text-xs">{r.sku}</span> },
          { key: "warehouses", label: "By warehouse", render: r => <span className="flex flex-wrap gap-1">{r.warehouses.map((w: any) => <Badge key={w.warehouseId}>{w.code}: {w.onHand}{w.reserved ? ` (${w.reserved} res.)` : ""}</Badge>)}</span>, value: r => r.warehouses.map((w: any) => `${w.code}:${w.onHand}`).join(" ") },
          { key: "onHand", label: "On hand", sort: "onHand", align: "right" },
          { key: "reserved", label: "Reserved", align: "right" },
          { key: "available", label: "Available", sort: "available", align: "right", render: r => <span className="flex items-center justify-end gap-2"><b>{r.available}</b><Badge status={r.level === "low" ? "low_stock" : r.level}>{r.level === "in" ? "In stock" : r.level === "low" ? "Low" : "Out"}</Badge></span> },
          { key: "value", label: "Value", sort: "value", align: "right", render: r => inr(r.value), defaultHidden: true },
          ...(manage ? [{ key: "_a", label: "", hideable: false, align: "right" as const, render: (r: any) => <span className="flex justify-end"><IconButton label={`Adjust ${r.sku}`} onClick={() => setAdjust(r)}><SlidersHorizontal className="size-4" /></IconButton><IconButton label={`Transfer ${r.sku}`} onClick={() => setTransfer(r)}><ArrowLeftRight className="size-4" /></IconButton></span> }] : []),
        ]} />
      {adjust && <AdjustModal row={adjust} warehouses={whs} onClose={() => setAdjust(null)} />}
      {transfer && <TransferModal row={transfer} warehouses={whs} onClose={() => setTransfer(null)} />}
    </>
  );
}

function AdjustModal({ row, warehouses, onClose }: { row: any; warehouses: any[]; onClose: () => void }) {
  const [wh, setWh] = useState(String(row.warehouses[0]?.warehouseId ?? warehouses[0]?.id ?? "")); const [mode, setMode] = useState("add"); const [qty, setQty] = useState(""); const [reason, setReason] = useState("");
  const [run, { isLoading }] = useAction(); const cur = row.warehouses.find((w: any) => String(w.warehouseId) === wh);
  const before = cur?.onHand ?? 0; const n = Number(qty || 0); const after = mode === "add" ? before + n : mode === "remove" ? before - n : n;
  const err = qty === "" ? "" : !/^\d+$/.test(qty) ? "Whole numbers only" : after < (cur?.reserved ?? 0) ? `Can't go below the ${cur?.reserved} reserved unit(s)` : "";
  return (
    <Modal open onClose={onClose} title={`Adjust stock · ${row.sku}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} disabled={!qty || !!err || reason.trim().length < 3} onClick={async () => { if (await run({ path: "/inventory/adjust", body: { variantId: row.variantId, warehouseId: Number(wh), mode, qty: n, reason } }, `Stock updated: ${before} → ${after}`)) onClose(); }}>Save adjustment</Button></>}>
      <p className="mb-4 text-sm text-muted">{row.product} · {row.title}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Warehouse"><Select value={wh} onChange={e => setWh(e.target.value)} options={warehouses.filter(w => w.active).map(w => ({ value: w.id, label: w.code }))} /></Field>
        <Field label="Change"><Select value={mode} onChange={e => setMode(e.target.value)} options={[{ value: "add", label: "Add units" }, { value: "remove", label: "Remove units" }, { value: "set", label: "Set exact count" }]} /></Field>
        <Field label="Quantity" error={err}><Input inputMode="numeric" value={qty} invalid={!!err} onChange={e => setQty(e.target.value)} /></Field>
        <div className="flex items-end pb-2 text-sm">On hand: <b className="mx-1 tabular">{before}</b> → <b className="ml-1 tabular">{qty && !err ? after : "…"}</b></div>
        <Field label="Reason" required className="sm:col-span-2" hint="Saved to stock history"><Select value={reason} onChange={e => setReason(e.target.value)} options={["Cycle count correction", "Damaged in storage", "Found during audit", "Customer return (manual)", "Theft or loss", "Opening stock"]} placeholder="Choose a reason" /></Field>
      </div>
    </Modal>
  );
}
function TransferModal({ row, warehouses, onClose }: { row: any; warehouses: any[]; onClose: () => void }) {
  const act = warehouses.filter(w => w.active);
  const [from, setFrom] = useState(String(row.warehouses.find((w: any) => w.onHand - w.reserved > 0)?.warehouseId ?? act[0]?.id ?? "")); const [to, setTo] = useState(String(act.find(w => String(w.id) !== from)?.id ?? "")); const [qty, setQty] = useState(""); const [note, setNote] = useState("");
  const [run, { isLoading }] = useAction(); const src = row.warehouses.find((w: any) => String(w.warehouseId) === from); const free = (src?.onHand ?? 0) - (src?.reserved ?? 0);
  const err = qty === "" ? "" : !/^\d+$/.test(qty) || +qty < 1 ? "Enter at least 1" : +qty > free ? `Only ${free} free to move` : from === to ? "Pick two different warehouses" : "";
  return (
    <Modal open onClose={onClose} title={`Transfer stock · ${row.sku}`} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} disabled={!qty || !!err} onClick={async () => { if (await run({ path: "/inventory/transfer", body: { variantId: row.variantId, from: +from, to: +to, qty: +qty, note: note || undefined } }, r => `Transferred (${r.ref})`)) onClose(); }}>Transfer</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="From" hint={`${free} free`}><Select value={from} onChange={e => setFrom(e.target.value)} options={act.map(w => ({ value: w.id, label: w.code }))} /></Field>
        <Field label="To"><Select value={to} onChange={e => setTo(e.target.value)} options={act.map(w => ({ value: w.id, label: w.code }))} /></Field>
        <Field label="Quantity" error={err}><Input inputMode="numeric" value={qty} invalid={!!err} onChange={e => setQty(e.target.value)} /></Field>
        <Field label="Note"><Input value={note} onChange={e => setNote(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

const MOVE_TONE: Record<string, any> = { sale: "blue", reserve: "violet", release: "gray", receipt: "green", return: "green", adjustment: "amber", "transfer-in": "gray", "transfer-out": "gray" };
export function Movements() {
  const whs = useWarehouses();
  return (
    <>
      <PageHeader title="Stock history" subtitle="Every change to stock: sales, reservations, receipts, returns, transfers and manual adjustments." />
      <DataTable path="/inventory/movements" defaultSort="createdAt" searchPlaceholder="SKU, product or reference"
        filters={[{ key: "type", label: "Type", type: "select", options: Object.keys(MOVE_TONE).map(k => ({ value: k, label: title(k) })) }, { key: "warehouseId", label: "Warehouse", type: "select", options: whs.map((w: any) => ({ value: w.id, label: w.code })) }, { key: "when", label: "Date", type: "date-range" }]}
        columns={[
          { key: "createdAt", label: "When", sort: "createdAt", render: m => <span className="text-muted">{dateTime(m.createdAt)}</span> },
          { key: "product", label: "Item", render: m => <span>{m.product}<span className="block font-mono text-xs text-muted">{m.sku}</span></span> },
          { key: "type", label: "Type", render: m => <Badge tone={MOVE_TONE[m.type]}>{title(m.type)}</Badge> },
          { key: "qty", label: "Change", sort: "qty", align: "right", render: m => <b className={m.qty > 0 ? "text-emerald-600" : "text-red-600"}>{m.qty > 0 ? "+" : ""}{m.qty}</b> },
          { key: "warehouse", label: "Warehouse" },
          { key: "ref", label: "Reference / reason", render: m => <span>{m.ref}{m.reason && <span className="block text-xs text-muted">{m.reason}</span>}</span> },
          { key: "staff", label: "By", render: m => m.staff ?? "System" },
        ]} />
    </>
  );
}

/* ---------- purchase orders ---------- */
export function PurchaseOrders() {
  const can = useCan();
  return (
    <>
      <PageHeader title="Purchase orders" subtitle="Order stock from suppliers and receive it into a warehouse." actions={can("inventory:manage") && <Button variant="primary" to="/inventory/purchase-orders/new" icon={<Plus className="size-4" />}>New purchase order</Button>} />
      <DataTable path="/purchase-orders" defaultSort="createdAt" rowHref={p => `/inventory/purchase-orders/${p.id}`} searchPlaceholder="PO number or supplier"
        tabs={[{ key: "all", label: "All" }, { key: "open", label: "Open", params: { status: "draft,sent,partial" } }, { key: "received", label: "Received", params: { status: "received" } }, { key: "cancelled", label: "Cancelled", params: { status: "cancelled" } }]}
        columns={[
          { key: "number", label: "PO", render: p => <Link to={`/inventory/purchase-orders/${p.id}`} className="font-semibold hover:text-brand">{p.number}</Link> },
          { key: "supplier", label: "Supplier", render: p => p.supplier.name, value: p => p.supplier.name },
          { key: "status", label: "Status", render: p => <Badge status={p.status === "partial" ? "processing" : p.status === "received" ? "completed" : p.status}>{title(p.status)}</Badge> },
          { key: "lines", label: "Units", align: "right", render: p => `${p.lines.reduce((s: number, l: any) => s + l.received, 0)} / ${p.lines.reduce((s: number, l: any) => s + l.qty, 0)}` },
          { key: "expectedAt", label: "Expected", sort: "expectedAt", render: p => date(p.expectedAt) },
          { key: "total", label: "Total", sort: "total", align: "right", render: p => inr(p.total) },
        ]} />
    </>
  );
}

export function PurchaseOrderForm() {
  const nav = useNavigate(); const toast = useToast(); const [run, { isLoading }] = useAction();
  const { data: sup } = useGetQuery({ path: "/suppliers", params: { pageSize: 200 } }); const whs = useWarehouses();
  const [q, setQ] = useState(""); const { data: found } = useGetQuery({ path: "/inventory/stock", params: { q, pageSize: 8 } }, { skip: q.length < 2 });
  const [f, setF] = useState({ supplierId: "", warehouseId: "", expectedAt: "", notes: "" }); const [lines, setLines] = useState<any[]>([]);
  useEffect(() => { if (!f.warehouseId && whs.length) setF(x => ({ ...x, warehouseId: String(whs.find((w: any) => w.isDefault)?.id ?? whs[0].id) })); }, [whs]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = lines.reduce((s, l) => s + (+l.qty || 0) * (+l.cost || 0), 0);
  const save = async () => {
    if (!f.supplierId) return toast.error("Choose a supplier"); if (!lines.length) return toast.error("Add at least one item");
    if (lines.some(l => !(+l.qty > 0) || !/^\d+$/.test(String(l.cost)))) return toast.error("Each line needs a quantity above 0 and a whole-rupee cost");
    const r = await run({ path: "/purchase-orders", body: { supplierId: +f.supplierId, warehouseId: +f.warehouseId, expectedAt: f.expectedAt || undefined, notes: f.notes || undefined, lines: lines.map(l => ({ variantId: l.variantId, qty: +l.qty, cost: +l.cost })) } }, r => `${r.number} created as a draft`);
    if (r) nav(`/inventory/purchase-orders/${r.id}`);
  };
  return (
    <>
      <PageHeader back={{ to: "/inventory/purchase-orders", label: "Purchase orders" }} title="New purchase order" actions={<Button variant="primary" loading={isLoading} onClick={save}>Create draft</Button>} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Items" className="xl:col-span-2">
          <div className="relative"><Input aria-label="Find a product to add" placeholder="Search products or SKUs to add…" value={q} onChange={e => setQ(e.target.value)} />
            {q.length >= 2 && found?.data?.length > 0 && <ul className="absolute z-10 mt-1 w-full rounded-lg border border-line bg-surface p-1 shadow-xl">{found.data.map((v: any) => <li key={v.variantId}><button className="flex w-full justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-surface-2" onClick={() => { if (!lines.some(l => l.variantId === v.variantId)) setLines(ls => [...ls, { variantId: v.variantId, sku: v.sku, name: `${v.product} (${v.title})`, qty: "10", cost: "" }]); setQ(""); }}><span>{v.product} · {v.title}<span className="block font-mono text-xs text-muted">{v.sku}</span></span><span className="text-xs text-muted">{v.available} available</span></button></li>)}</ul>}
          </div>
          {lines.length === 0 ? <p className="py-8 text-center text-sm text-muted">Search above to add items.</p> : (
            <table className="mt-3 w-full text-sm"><thead><tr className="text-left text-xs uppercase text-muted"><th className="py-2">Item</th><th className="py-2">Qty</th><th className="py-2">Unit cost</th><th className="py-2 text-right">Line total</th><th /></tr></thead>
              <tbody>{lines.map((l, i) => <tr key={l.variantId} className="border-t border-line"><td className="py-2">{l.name}<span className="block font-mono text-xs text-muted">{l.sku}</span></td><td><Input aria-label="Quantity" className="h-8 w-20" value={l.qty} onChange={e => setLines(ls => ls.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x)))} /></td><td><Input aria-label="Unit cost" className="h-8 w-28" prefix="₹" value={l.cost} onChange={e => setLines(ls => ls.map((x, j) => (j === i ? { ...x, cost: e.target.value.replace(/\D/g, "") } : x)))} /></td><td className="text-right tabular">{inr((+l.qty || 0) * (+l.cost || 0))}</td><td><IconButton label="Remove" onClick={() => setLines(ls => ls.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton></td></tr>)}</tbody>
              <tfoot><tr className="border-t border-line font-bold"><td colSpan={3} className="py-2 text-right">Total</td><td className="text-right tabular">{inr(total)}</td><td /></tr></tfoot></table>
          )}
        </Card>
        <Card title="Details"><div className="grid gap-4">
          <Field label="Supplier" required><Select value={f.supplierId} onChange={e => setF({ ...f, supplierId: e.target.value })} options={(sup?.data ?? []).filter((s: any) => s.active).map((s: any) => ({ value: s.id, label: s.name }))} placeholder="Choose…" /></Field>
          <Field label="Deliver to"><Select value={f.warehouseId} onChange={e => setF({ ...f, warehouseId: e.target.value })} options={whs.filter((w: any) => w.active).map((w: any) => ({ value: w.id, label: `${w.code} · ${w.name}` }))} /></Field>
          <Field label="Expected delivery"><Input type="date" value={f.expectedAt} min={new Date().toISOString().slice(0, 10)} onChange={e => setF({ ...f, expectedAt: e.target.value })} /></Field>
          <Field label="Notes"><Textarea value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></Field>
        </div></Card>
      </div>
    </>
  );
}

export function PurchaseOrderDetail() {
  const { id } = useParams(); const can = useCan(); const manage = can("inventory:manage");
  const { data: p, isLoading, error, refetch } = useGetQuery({ path: `/purchase-orders/${id}` });
  const [run, { isLoading: busy }] = useAction(); const [recv, setRecv] = useState<Record<number, string> | null>(null);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !p) return <Skeleton className="h-72" />;
  const status = (s: string) => run({ path: `/purchase-orders/${p.id}`, method: "PATCH", body: { status: s } }, `${p.number}: ${title(s)}`);
  return (
    <>
      <PageHeader back={{ to: "/inventory/purchase-orders", label: "Purchase orders" }} title={<span className="flex items-center gap-2">{p.number}<Badge status={p.status === "partial" ? "processing" : p.status === "received" ? "completed" : p.status}>{title(p.status)}</Badge></span>} subtitle={`${p.supplier.name} · deliver to ${p.warehouse?.code}`}
        actions={manage && <>
          {p.status === "draft" && <Button variant="primary" loading={busy} onClick={() => status("sent")}>Mark as sent to supplier</Button>}
          {["sent", "partial"].includes(p.status) && <Button variant="primary" onClick={() => setRecv(Object.fromEntries(p.lines.map((l: any) => [l.variantId, String(l.qty - l.received)])))}>Receive stock</Button>}
          {["draft", "sent"].includes(p.status) && <Button variant="ghost" className="text-red-600" loading={busy} onClick={() => status("cancelled")}>Cancel PO</Button>}
        </>} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Lines" padded={false} className="xl:col-span-2">
          <table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs uppercase text-muted"><th className="px-4 py-2">Item</th><th className="px-4 py-2 text-right">Ordered</th><th className="px-4 py-2 text-right">Received</th><th className="px-4 py-2 text-right">Cost</th><th className="px-4 py-2 text-right">Total</th></tr></thead>
            <tbody>{p.lines.map((l: any) => <tr key={l.variantId} className="border-b border-line last:border-0"><td className="px-4 py-2.5">{l.title}<span className="block font-mono text-xs text-muted">{l.sku}</span></td><td className="px-4 py-2.5 text-right tabular">{l.qty}</td><td className="px-4 py-2.5 text-right tabular"><span className={l.received >= l.qty ? "text-emerald-600" : ""}>{l.received}</span></td><td className="px-4 py-2.5 text-right tabular">{inr(l.cost)}</td><td className="px-4 py-2.5 text-right tabular">{inr(l.cost * l.qty)}</td></tr>)}</tbody>
            <tfoot><tr className="font-bold"><td colSpan={4} className="px-4 py-2.5 text-right">Total</td><td className="px-4 py-2.5 text-right tabular">{inr(p.total)}</td></tr></tfoot></table>
        </Card>
        <div className="space-y-4">
          <Card title="Details"><DL items={[["Supplier", <Link to={`/suppliers/${p.supplier.id}`} className="hover:text-brand">{p.supplier.name}</Link>], ["Terms", p.supplier.terms], ["Warehouse", p.warehouse?.name], ["Expected", date(p.expectedAt)], ["Created", dateTime(p.createdAt)], ["Notes", p.notes]]} /></Card>
          <Card title="Goods received">{p.receipts.length === 0 ? <p className="text-sm text-muted">Nothing received yet.</p> : p.receipts.map((g: any) => <p key={g.id} className="text-sm">{dateTime(g.createdAt)}: {g.lines.reduce((s: number, l: any) => s + l.qty, 0)} units{g.note && <span className="block text-xs text-muted">{g.note}</span>}</p>)}</Card>
        </div>
      </div>
      <Modal open={!!recv} onClose={() => setRecv(null)} title={`Receive stock · ${p.number}`} footer={<><Button onClick={() => setRecv(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={async () => { if (await run({ path: `/purchase-orders/${p.id}/receive`, body: { lines: Object.entries(recv!).map(([v, q]) => ({ variantId: +v, qty: +q || 0 })) } }, "Stock received and added to inventory")) setRecv(null); }}>Add to stock</Button></>}>
        <Notice>Received units are added to {p.warehouse?.code} on hand straight away.</Notice>
        <div className="mt-3 space-y-2">{recv && p.lines.map((l: any) => <div key={l.variantId} className="flex items-center gap-3 text-sm"><span className="flex-1">{l.title}<span className="block text-xs text-muted">{l.qty - l.received} still due</span></span><Input aria-label={`Received ${l.sku}`} className="w-24" value={recv[l.variantId]} onChange={e => setRecv({ ...recv, [l.variantId]: e.target.value.replace(/\D/g, "") })} /></div>)}</div>
      </Modal>
    </>
  );
}

export function Receipts() {
  return (
    <>
      <PageHeader title="Goods received" subtitle="Every delivery received against a purchase order." />
      <DataTable path="/purchase-orders/receipts" defaultSort="createdAt" columns={[
        { key: "createdAt", label: "Received", render: g => dateTime(g.createdAt) },
        { key: "po", label: "Purchase order", render: g => <Link to={`/inventory/purchase-orders/${g.po.id}`} className="font-semibold hover:text-brand">{g.po.number}</Link>, value: g => g.po.number },
        { key: "supplier", label: "Supplier", render: g => g.po.supplier.name, value: g => g.po.supplier.name },
        { key: "units", label: "Units", align: "right" },
        { key: "note", label: "Note", render: g => <span className="text-muted">{g.note ?? "–"}</span> },
      ]} />
    </>
  );
}
