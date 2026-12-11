import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, PackageCheck, Printer, Zap } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { useAction, useCan, useToast } from "@/app/hooks";
import { Badge, Button, Card, Checkbox, Empty, ErrorState, PageHeader, Skeleton, clsx } from "@/components/ui";
import { ORDER_ACTIONS, ORDER_FLOW } from "@/lib/constants";
import { ago, inr } from "@/lib/format";

const nextOf = (s: string) => ORDER_FLOW[ORDER_FLOW.indexOf(s) + 1];

/* Kanban-style board: one column per warehouse stage, move one order or a whole column. */
export function FulfilmentBoard() {
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/orders/board" }, { pollingInterval: 30000 });
  const can = useCan(); const [run, { isLoading: busy }] = useAction(); const toast = useToast();
  const moveAll = async (ids: number[], status: string) => { const r = await run({ path: "/orders/bulk-status", body: { ids, status } }, r => `${r.done} order(s) moved`); if (r?.failed?.length) toast.error(`${r.failed.length} couldn't move`, r.failed[0].error); };
  return (
    <>
      <PageHeader title="Fulfilment board" subtitle="Orders waiting in the warehouse, oldest first. Updates every 30 seconds."
        actions={<><Button to="/fulfilment/picking" icon={<Printer className="size-4" />}>Picking</Button><Button to="/fulfilment/packing" icon={<PackageCheck className="size-4" />}>Packing</Button></>} />
      {error ? <Card><ErrorState error={error} retry={refetch} /></Card> : (
        <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-5">
          {(isLoading ? Array.from({ length: 5 }, (_, i) => ({ key: String(i), label: "", orders: [] })) : data.stages).map((col: any) => (
            <section key={col.key} className="flex min-w-[240px] flex-col rounded-xl border border-line bg-surface-2/50">
              <header className="flex items-center justify-between px-3 py-2.5"><h2 className="text-sm font-bold">{col.label}</h2><span className="rounded-full bg-surface px-2 text-xs font-bold tabular">{col.orders.length}</span></header>
              {can("orders:manage") && col.orders.length > 0 && nextOf(col.key) && <div className="px-3 pb-2"><Button size="sm" className="w-full" icon={<Zap className="size-3.5" />} loading={busy} onClick={() => moveAll(col.orders.map((o: any) => o.id), nextOf(col.key))}>{ORDER_ACTIONS[nextOf(col.key)]} (all)</Button></div>}
              <div className="flex flex-col gap-2 px-2 pb-2">
                {isLoading && <Skeleton className="h-24" />}
                {!isLoading && col.orders.length === 0 && <p className="px-2 py-6 text-center text-xs text-muted">Nothing waiting</p>}
                {col.orders.map((o: any) => (
                  <article key={o.id} className="rounded-lg border border-line bg-surface p-3 text-sm shadow-sm">
                    <div className="flex items-center justify-between"><Link to={`/orders/${o.id}`} className="font-bold hover:text-brand">{o.number}</Link>{o.deliveryOption === "Express" && <Badge tone="brand">Express</Badge>}</div>
                    <p className="text-xs text-muted">{o.customer?.name ?? "Guest"} · {o.city} · {ago(o.placedAt)}</p>
                    <ul className="mt-2 space-y-0.5 text-xs">{o.lines.map((l: any) => <li key={l.id} className="truncate">{l.qty}× {l.name} <span className="text-muted">{l.options}</span></li>)}</ul>
                    {can("orders:manage") && nextOf(col.key) && <Button size="sm" variant="ghost" className="mt-2 w-full" onClick={() => run({ path: `/orders/${o.id}/status`, body: { status: nextOf(col.key) } }, `${o.number} moved`)}>{ORDER_ACTIONS[nextOf(col.key)]}</Button>}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/* Pick list: everything to pick, grouped by SKU, with a printable list. */
export function Picking() {
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/orders/board", params: { stages: "inventory_reserved,picking" } });
  const [run, { isLoading: busy }] = useAction(); const can = useCan();
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  const reserved = data?.stages[0].orders ?? [], picking = data?.stages[1].orders ?? [];
  const bySku = new Map<string, { sku: string; name: string; options: string; qty: number; orders: string[] }>();
  for (const o of picking) for (const l of o.lines) { const r = bySku.get(l.sku) ?? { sku: l.sku, name: l.name, options: l.options, qty: 0, orders: [] as string[] }; r.qty += l.qty; r.orders.push(o.number); bySku.set(l.sku, r); }
  return (
    <>
      <PageHeader title="Picking" subtitle="Collect items from the shelves for orders in the Picking stage."
        actions={<>{picking.length > 0 && <Button icon={<Printer className="size-4" />} onClick={() => window.open(`/print/picklist`, "_blank")}>Print pick list</Button>}{can("orders:manage") && reserved.length > 0 && <Button variant="primary" loading={busy} onClick={() => run({ path: "/orders/bulk-status", body: { ids: reserved.map((o: any) => o.id), status: "picking" } }, r => `Started picking ${r.done} order(s)`)}>Start picking {reserved.length} reserved order(s)</Button>}</>} />
      <Card title={`Items to pick (${bySku.size} SKUs, ${picking.length} orders)`} padded={false}>
        {isLoading ? <div className="p-4"><Skeleton className="h-40" /></div> : bySku.size === 0 ? <Empty title="Nothing to pick" body={reserved.length ? "Start picking the reserved orders above." : "Orders appear here once their stock is reserved."} /> : (
          <table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs font-semibold uppercase text-muted"><th className="px-4 py-2.5">SKU</th><th className="px-4 py-2.5">Item</th><th className="px-4 py-2.5 text-right">Qty</th><th className="px-4 py-2.5">Orders</th></tr></thead>
            <tbody>{[...bySku.values()].map(r => <tr key={r.sku} className="border-b border-line last:border-0"><td className="px-4 py-2.5 font-mono text-xs">{r.sku}</td><td className="px-4 py-2.5"><b>{r.name}</b><span className="block text-xs text-muted">{r.options}</span></td><td className="px-4 py-2.5 text-right text-base font-extrabold tabular">{r.qty}</td><td className="px-4 py-2.5 text-xs text-muted">{r.orders.join(", ")}</td></tr>)}</tbody></table>
        )}
      </Card>
      {picking.length > 0 && can("orders:manage") && <div className="mt-4 flex justify-end"><Button variant="primary" loading={busy} onClick={() => run({ path: "/orders/bulk-status", body: { ids: picking.map((o: any) => o.id), status: "packing" } }, r => `${r.done} order(s) moved to packing`)}>All picked: send {picking.length} order(s) to packing</Button></div>}
    </>
  );
}

/* Packing station: check each item into the box, then pack (creates the shipping label). */
export function Packing() {
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/orders/board", params: { stages: "packing" } });
  const [run, { isLoading: busy }] = useAction(); const can = useCan();
  const [checked, setChecked] = useState<Record<number, Set<number>>>({});
  const [active, setActive] = useState<number | null>(null);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  const orders = data?.stages[0].orders ?? []; const cur = orders.find((o: any) => o.id === active) ?? orders[0];
  const set = cur ? checked[cur.id] ?? new Set() : new Set<number>(); const all = cur && cur.lines.every((l: any) => set.has(l.id));
  return (
    <>
      <PageHeader title="Packing" subtitle="Scan or tick each item into the box. Packing creates the shipping label." />
      {isLoading ? <Skeleton className="h-64" /> : orders.length === 0 ? <Card><Empty icon={<PackageCheck className="size-5" />} title="Nothing to pack" body="Orders arrive here once they're picked." /></Card> : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Card title={`Queue (${orders.length})`} padded={false}>
            <ul>{orders.map((o: any) => <li key={o.id}><button onClick={() => setActive(o.id)} className={clsx("flex w-full items-center justify-between border-b border-line px-4 py-2.5 text-left text-sm last:border-0", cur?.id === o.id ? "bg-[color-mix(in_oklab,var(--brand)_8%,transparent)]" : "hover:bg-surface-2")}><span><b>{o.number}</b><span className="block text-xs text-muted">{o.lines.length} line(s) · {ago(o.placedAt)}</span></span>{o.deliveryOption === "Express" && <Badge tone="brand">Express</Badge>}</button></li>)}</ul>
          </Card>
          {cur && (
            <Card title={<span>Packing <Link to={`/orders/${cur.id}`} className="text-brand">{cur.number}</Link></span>} subtitle={`${cur.customer?.name ?? "Guest"} · ${cur.city} · ${inr(cur.total)}`}>
              <ul className="space-y-2">{cur.lines.map((l: any) => (
                <li key={l.id}><label className={clsx("flex cursor-pointer items-center gap-3 rounded-lg border p-3", set.has(l.id) ? "border-emerald-500/50 bg-emerald-50 dark:bg-emerald-500/10" : "border-line")}>
                  <Checkbox label={`Packed ${l.name}`} checked={set.has(l.id)} onChange={v => setChecked(c => { const n = new Set(c[cur.id] ?? []); v ? n.add(l.id) : n.delete(l.id); return { ...c, [cur.id]: n }; })} />
                  {l.image && <img src={l.image} alt="" className="size-10 rounded-md object-cover" />}
                  <span className="flex-1"><b>{l.name}</b><span className="block text-xs text-muted">{l.options} · {l.sku}</span></span><span className="text-lg font-extrabold tabular">×{l.qty}</span>
                </label></li>
              ))}</ul>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
                <p className="text-sm text-muted">{all ? <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600"><CheckCircle2 className="size-4" />All items in the box</span> : `${set.size} of ${cur.lines.length} items checked`}</p>
                {can("orders:manage") && <Button variant="primary" disabled={!all} loading={busy} onClick={async () => { if (await run({ path: `/orders/${cur.id}/status`, body: { status: "ready_to_ship" } }, `${cur.number} packed: label created`)) { setActive(null); window.open(`/print/label/${cur.id}`, "_blank"); } }}>Pack & print label</Button>}
              </div>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
