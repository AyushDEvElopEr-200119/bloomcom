import { Link } from "react-router-dom";
import { useGetQuery } from "@/app/api";
import { useAction, useCan, useToast } from "@/app/hooks";
import { Badge, Button, PageHeader } from "@/components/ui";
import { DataTable, type BulkAction, type Col } from "@/components/data/DataTable";
import { ORDER_ACTIONS, ORDER_LABELS, PAY_LABEL } from "@/lib/constants";
import { dateTime, inr } from "@/lib/format";

export const orderColumns: Col[] = [
  { key: "number", label: "Order", sort: "number", render: o => <Link to={`/orders/${o.id}`} className="font-semibold hover:text-brand">{o.number}</Link> },
  { key: "placedAt", label: "Placed", sort: "placedAt", render: o => <span className="text-muted">{dateTime(o.placedAt)}</span>, value: o => o.placedAt },
  { key: "customer", label: "Customer", render: o => o.customer ? <span>{o.customer.name}<span className="block text-xs text-muted">{o.city}</span></span> : "Guest", value: o => o.customer?.name },
  { key: "status", label: "Status", sort: "status", render: o => <Badge status={o.status}>{ORDER_LABELS[o.status]}</Badge> },
  { key: "paymentStatus", label: "Payment", render: o => <span className="flex flex-col items-start gap-0.5"><Badge status={o.paymentStatus} /><span className="text-xs text-muted">{PAY_LABEL[o.paymentMethod]}</span></span> },
  { key: "items", label: "Items", align: "right" },
  { key: "total", label: "Total", sort: "total", align: "right", render: o => <b>{inr(o.total)}</b> },
];

export default function OrdersList() {
  const can = useCan(); const [run] = useAction(); const toast = useToast();
  const { data: sum } = useGetQuery({ path: "/orders/summary" });
  const c = (keys: string[]) => keys.reduce((s, k) => s + (sum?.counts?.[k] ?? 0), 0);
  const bulk = (status: string): BulkAction => ({ label: ORDER_ACTIONS[status], run: async ids => { const r = await run({ path: "/orders/bulk-status", body: { ids, status } }, r => `${r.done} order(s) moved to ${ORDER_LABELS[status]}`); if (r?.failed?.length) toast.error(`${r.failed.length} order(s) couldn't move`, r.failed.slice(0, 3).map((f: any) => f.error).join(" · ")); } });
  const tabs = [
    { key: "all", label: "All", n: Object.values(sum?.counts ?? {}).reduce((a: number, b: any) => a + b, 0) as number },
    { key: "new", label: "New", s: ["placed", "payment_verified"] },
    { key: "fulfil", label: "To fulfil", s: ["confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship"] },
    { key: "transit", label: "Shipped", s: ["shipped", "in_transit", "out_for_delivery"] },
    { key: "done", label: "Delivered", s: ["delivered", "payment_reconciled"] },
    { key: "cancelled", label: "Cancelled & failed", s: ["cancelled", "failed"] },
    { key: "returned", label: "Returned", s: ["returned"] },
  ];
  return (
    <>
      <PageHeader title="Orders" subtitle="Every order from the storefront, from placed to delivered." actions={<><Button to="/fulfilment">Fulfilment board</Button></>} />
      <DataTable path="/orders" columns={orderColumns} rowHref={o => `/orders/${o.id}`} defaultSort="placedAt" exportPath="/orders/export" exportName="bloom-orders.csv"
        searchPlaceholder="Order number, customer, email or SKU"
        tabs={tabs.map(t => ({ key: t.key, label: t.label, params: t.s ? { status: t.s.join(",") } : {} }))}
        tabCounts={Object.fromEntries(tabs.map(t => [t.key, t.n ?? c(t.s!)]))}
        filters={[
          { key: "status", label: "Status", type: "select", options: Object.entries(ORDER_LABELS).map(([value, label]) => ({ value, label })) },
          { key: "paymentStatus", label: "Payment status", type: "select", options: ["pending", "paid", "failed", "refunded", "partially_refunded", "reconciled"] },
          { key: "paymentMethod", label: "Payment method", type: "select", options: Object.entries(PAY_LABEL).map(([value, label]) => ({ value, label })) },
          { key: "placed", label: "Placed", type: "date-range" },
        ]}
        bulkActions={can("orders:manage") ? [bulk("confirmed"), bulk("inventory_reserved"), bulk("picking"), bulk("packing"), bulk("ready_to_ship"), bulk("shipped")] : undefined} />
    </>
  );
}
