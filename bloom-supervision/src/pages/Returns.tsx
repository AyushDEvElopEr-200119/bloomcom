import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useGetQuery } from "@/app/api";
import { useAction, useCan } from "@/app/hooks";
import { Badge, Button, Card, DL, ErrorState, Field, Grid, Input, Notice, PageHeader, Skeleton } from "@/components/ui";
import { DataTable } from "@/components/data/DataTable";
import { RankBars, StatCard } from "@/components/data/Charts";
import { Timeline } from "@/components/data/Timeline";
import { RETURN_ACTIONS, RETURN_LABELS } from "@/lib/constants";
import { dateTime, inr, title } from "@/lib/format";

const OPEN = "requested,approved,pickup_scheduled,picked_up,received,qc_passed";

export function ReturnsList() {
  return (
    <>
      <PageHeader title="Returns & exchanges" subtitle="Approve requests, book reverse pickups, inspect items and refund." />
      <DataTable path="/returns" defaultSort="createdAt" rowHref={r => `/returns/${r.id}`} searchPlaceholder="Return number, order or customer"
        tabs={[{ key: "open", label: "Open", params: { status: OPEN } }, { key: "requested", label: "Needs decision", params: { status: "requested" } }, { key: "all", label: "All" }, { key: "closed", label: "Closed", params: { status: "refunded,replacement_shipped,closed,rejected,qc_failed" } }]}
        filters={[{ key: "type", label: "Type", type: "select", options: ["return", "exchange"] }]}
        columns={[
          { key: "number", label: "Return", render: r => <Link to={`/returns/${r.id}`} className="font-semibold hover:text-brand">{r.number}</Link> },
          { key: "order", label: "Order", render: r => <Link to={`/orders/${r.order.id}`} className="hover:text-brand">{r.order.number}</Link>, value: r => r.order.number },
          { key: "customer", label: "Customer", render: r => r.order.customer?.name ?? "Guest", value: r => r.order.customer?.name },
          { key: "type", label: "Type", render: r => <Badge tone={r.type === "exchange" ? "violet" : "gray"}>{title(r.type)}</Badge> },
          { key: "reason", label: "Reason" },
          { key: "status", label: "Status", render: r => <Badge status={r.status}>{RETURN_LABELS[r.status]}</Badge> },
          { key: "createdAt", label: "Requested", sort: "createdAt", render: r => <span className="text-muted">{dateTime(r.createdAt)}</span> },
          { key: "amount", label: "Value", sort: "amount", align: "right", render: r => inr(r.amount) },
        ]} />
    </>
  );
}

export function ReturnDetail() {
  const { id } = useParams(); const can = useCan();
  const { data: r, isLoading, error, refetch } = useGetQuery({ path: `/returns/${id}` });
  const [run, { isLoading: busy }] = useAction(); const [note, setNote] = useState("");
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !r) return <Skeleton className="h-72" />;
  return (
    <>
      <PageHeader back={{ to: "/returns", label: "Returns" }} title={<span className="flex items-center gap-2">{r.number}<Badge status={r.status}>{RETURN_LABELS[r.status]}</Badge></span>} subtitle={`${title(r.type)} for order ${r.order.number} · requested ${dateTime(r.createdAt)}`} />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {can("returns:manage") && r.next.length > 0 && (
            <Card title="Next step">
              {r.status === "requested" && <Field label="Note to the customer (optional)" className="mb-3"><Input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Approved: pickup within 2 days" /></Field>}
              {r.next.includes("qc_passed") && <div className="mb-3"><Notice>Passing quality check puts the items back into stock{r.type === "return" ? " and lets you refund" : ""}.</Notice></div>}
              <div className="flex flex-wrap gap-2">{r.next.filter((s: string) => !(s === "refunded" && r.type !== "return") && !(s === "replacement_shipped" && r.type !== "exchange")).map((s: string, i: number) => (
                <Button key={s} variant={s === "rejected" || s === "qc_failed" ? "secondary" : i === 0 ? "primary" : "secondary"} className={s === "rejected" || s === "qc_failed" ? "text-red-600" : ""} loading={busy}
                  onClick={async () => { if (await run({ path: `/returns/${r.id}/status`, body: { status: s, note: note || undefined } }, `${r.number}: ${RETURN_LABELS[s]}`)) setNote(""); }}>{RETURN_ACTIONS[s]}{s === "refunded" ? ` ${inr(r.amount)}` : ""}</Button>
              ))}</div>
            </Card>
          )}
          <Card title="Items" padded={false}>
            <table className="w-full text-sm"><tbody>{r.items.map((l: any) => (
              <tr key={l.orderItemId} className="border-b border-line last:border-0">
                <td className="w-14 py-3 pl-4">{l.item?.image && <img src={l.item.image} alt="" className="size-11 rounded-lg object-cover" />}</td>
                <td className="px-3 py-3"><b>{l.item?.name}</b><p className="text-xs text-muted">{l.item?.options} · {l.item?.sku}</p>{l.swap && <Badge tone="violet" className="mt-1">Exchange for: {l.swap}</Badge>}</td>
                <td className="px-4 py-3 text-right tabular">{l.qty} × {inr(l.item?.price)}</td>
              </tr>
            ))}</tbody></table>
          </Card>
          {r.refunds.length > 0 && <Card title="Refunds">{r.refunds.map((x: any) => <div key={x.id} className="flex justify-between text-sm"><span>{x.number} · {title(x.method)}</span><span className="flex gap-2"><Badge status={x.status} /><b>{inr(x.amount)}</b></span></div>)}</Card>}
          {r.shipment && <Card title="Reverse pickup"><Timeline items={r.shipment.events.slice().reverse().map((e: any) => ({ at: e.at, title: title(e.status), body: e.note }))} /><p className="mt-3 text-sm text-muted">{r.shipment.courier?.name} · AWB {r.shipment.awb}</p></Card>}
        </div>
        <div className="space-y-4">
          <Card title="Request"><DL items={[["Reason", r.reason], ["Customer note", r.note], ["Refund to", title(r.refundTo)], ["Value", inr(r.amount)], ["Restocked", r.restocked ? "Yes" : "Not yet"], ["Decision note", r.decisionNote]]} /></Card>
          <Card title="Order"><Link to={`/orders/${r.order.id}`} className="font-bold hover:text-brand">{r.order.number}</Link><p className="text-sm text-muted">{r.order.customer?.name} · {r.order.customer?.email}</p><p className="mt-1 text-sm">Order total {inr(r.order.total)}</p></Card>
        </div>
      </div>
    </>
  );
}

export function ReturnAnalytics() {
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/returns/analytics" });
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  return (
    <>
      <PageHeader title="Return analytics" subtitle="Why customers send things back, across all time." actions={<Button to="/reports/returns">Returns report</Button>} />
      <Grid cols={3}>
        <StatCard label="Return rate" loading={isLoading} value={`${data?.returnRate ?? 0}%`} hint="of delivered orders" />
        <StatCard label="Value of returns" loading={isLoading} value={inr(data?.value)} />
        <StatCard label="Requests" loading={isLoading} value={data?.byStatus.reduce((s: number, x: any) => s + x.value, 0)} />
      </Grid>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="By reason">{isLoading ? <Skeleton className="h-40" /> : <RankBars items={data.byReason} />}</Card>
        <Card title="By status">{isLoading ? <Skeleton className="h-40" /> : <RankBars items={data.byStatus.map((x: any) => ({ ...x, name: RETURN_LABELS[x.name] ?? x.name }))} />}</Card>
        <Card title="Returns vs exchanges">{isLoading ? <Skeleton className="h-40" /> : <RankBars items={data.byType} />}</Card>
      </div>
    </>
  );
}
