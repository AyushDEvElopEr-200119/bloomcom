import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, ClipboardList, Download, Headset, RotateCcw, ShoppingBag, Star, Wallet } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { download, useCan, useMe, useToast } from "@/app/hooks";
import { Badge, Card, ErrorState, PageHeader, Skeleton, clsx } from "@/components/ui";
import { RankBars, TrendChart } from "@/components/data/Charts";
import { RangePicker, useRange } from "@/components/data/RangePicker";
import { ORDER_LABELS } from "@/lib/constants";
import { ago, inr, inrShort, num } from "@/lib/format";

type Row = { date: string; revenue: number; orders: number; customers: number };
/* Group the daily series so bar charts stay readable: daily up to a month, weekly up to a quarter, then monthly. */
function bucket(series: Row[]) {
  if (series.length <= 31) return series.map(r => ({ ...r, label: new Date(r.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) }));
  const monthly = series.length > 95; const map = new Map<string, Row & { label: string }>();
  series.forEach((r, i) => {
    const key = monthly ? r.date.slice(0, 7) : String(Math.floor(i / 7));
    const cur = map.get(key) ?? { ...r, revenue: 0, orders: 0, customers: 0, label: monthly ? new Date(r.date.slice(0, 7) + "-01").toLocaleDateString("en-IN", { month: "short" }) : new Date(r.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) };
    cur.revenue += r.revenue; cur.orders += r.orders; cur.customers += r.customers; map.set(key, cur);
  });
  return [...map.values()];
}

const Change = ({ v, light }: { v?: number; light?: boolean }) => v === undefined ? null : (
  <span className={clsx("inline-flex items-center gap-0.5 text-[13px] font-semibold", light ? "text-white/90" : v >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
    {v >= 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}{Math.abs(v)}%
  </span>
);
function MiniTip({ active, payload, money }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return <div className="rounded-lg bg-[#16161a] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg">{p.payload.label}: {money ? inr(p.value) : num(p.value)}</div>;
}
const initials = (n: string) => n.split(" ").map(x => x[0]).join("").slice(0, 2).toUpperCase();
const PAY_TEXT: Record<string, [string, string]> = { paid: ["Paid", "text-emerald-600 dark:text-emerald-400"], reconciled: ["Paid", "text-emerald-600 dark:text-emerald-400"], pending: ["Pending", "text-amber-600 dark:text-amber-400"], refunded: ["Refund", "text-red-600 dark:text-red-400"], partially_refunded: ["Part refund", "text-red-600 dark:text-red-400"], failed: ["Failed", "text-red-600 dark:text-red-400"] };

export default function Dashboard() {
  const me = useMe(); const can = useCan(); const r = useRange("30d"); const toast = useToast();
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/dashboard", params: r.params });
  const k = data?.kpis; const hr = new Date().getHours();
  const buckets = useMemo(() => (data ? bucket(data.series) : []), [data]);
  if (error) return <><PageHeader title="Overview" /><Card><ErrorState error={error} retry={refetch} /></Card></>;
  const vs = `vs previous ${data?.range?.days ?? ""} days`;
  const methods = (data?.paymentMethods ?? []) as { name: string; value: number }[];
  const methodTotal = methods.reduce((s, m) => s + m.value, 0); const cod = methods.find(m => m.name === "cod")?.value ?? 0;
  const prepaidPct = methodTotal ? Math.round(((methodTotal - cod) / methodTotal) * 100) : 0;
  const miniRevenue = buckets.slice(-10); const avgRevenue = miniRevenue.length ? miniRevenue.reduce((s, x) => s + x.revenue, 0) / miniRevenue.length : 0;
  const peak = miniRevenue.reduce((m, x, i) => (x.revenue > (miniRevenue[m]?.revenue ?? -1) ? i : m), 0);

  return (
    <>
      <PageHeader title="Overview" subtitle={`Good ${hr < 12 ? "morning" : hr < 17 ? "afternoon" : "evening"}, ${me?.name.split(" ")[0]}. Detailed information about your store.`} actions={<RangePicker />} />

      {data && (
        <div className="mb-5 flex flex-wrap gap-2">
          {[
            [data.attention.toConfirm, "orders to confirm", "/orders?tab=new", ClipboardList, "orders:view"],
            [data.attention.toFulfil, "orders to fulfil", "/fulfilment", ShoppingBag, "orders:view"],
            [data.attention.pendingReturns, "open returns", "/returns?tab=open", RotateCcw, "returns:view"],
            [data.attention.pendingRefunds, "refunds to process", "/payments/refunds?tab=pending", Wallet, "payments:view"],
            [data.attention.openTickets, "open tickets", "/support/tickets", Headset, "support:view"],
            [data.attention.pendingReviews, "reviews to moderate", "/products/reviews?status=pending", Star, "products:view"],
            [data.lowStock.count, "low-stock variants", "/inventory/low-stock", AlertTriangle, "inventory:view"],
          ].filter(([n, , , , p]) => (n as number) > 0 && can(p as string)).map(([n, label, to, Icon]) => {
            const I = Icon as typeof ClipboardList;
            return <Link key={label as string} to={to as string} className="inline-flex items-center gap-2 rounded-full bg-surface px-3.5 py-2 text-[13px] font-medium shadow-[var(--shadow)] border border-[var(--card-border)] hover:bg-surface-2"><I className="size-4 text-[var(--series-1)]" /><b className="tabular">{num(n as number)}</b> {label as string}</Link>;
          })}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---------- left ---------- */}
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <Card className="lg:col-span-2" title="Sales analytics" subtitle={<span className="inline-flex items-center gap-3"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[var(--viz-soft)]" />Revenue</span><span>{inr(k?.revenue.value)} · <Change v={k?.revenue.change} /></span></span>}
            actions={<Link to="/reports/sales" className="text-[13px] font-semibold text-brand">Full report</Link>}>
            {isLoading ? <Skeleton className="h-[260px]" /> : <BucketBars data={buckets} />}
          </Card>

          <Card title="Sales by category" actions={<Link to="/reports/products" aria-label="Product report" className="text-muted hover:text-ink"><ArrowUpRight className="size-4" /></Link>}>
            {isLoading ? <Skeleton className="h-[220px]" /> : <RankBars money items={data.categories.slice(0, 6)} />}
          </Card>

          <Card title="Last activity" padded={false} actions={<Link to="/orders" aria-label="All orders" className="text-muted hover:text-ink"><ArrowUpRight className="size-4" /></Link>}>
            {isLoading ? <div className="p-5"><Skeleton className="h-[220px]" /></div> : (
              <ul className="px-3 pb-3">{data.recentOrders.slice(0, 5).map((o: any, i: number) => { const [pt, pc] = PAY_TEXT[o.paymentStatus] ?? [o.paymentStatus, "text-muted"]; return (
                <li key={o.id}><Link to={`/orders/${o.id}`} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-surface-2">
                  <span className={clsx("grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-bold", i % 2 ? "bg-[#f6ddd2] text-[#7a3a22]" : "bg-[#e3dffb] text-[#3b3196]")}>{initials(o.customer)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{o.customer}</span><span className={clsx("block text-xs font-medium", pc)}>{pt}</span></span>
                  <span className="hidden text-xs text-muted sm:block">#{o.number}</span>
                  <span className="w-20 text-right text-[13.5px] font-semibold tabular">{inr(o.total)}</span>
                  <span className="hidden -space-x-2 md:flex">{o.items.slice(0, 3).map((it: any, j: number) => it.image ? <img key={j} src={it.image} alt="" title={it.name} className="size-8 rounded-full border-2 border-surface object-cover" /> : null)}</span>
                </Link></li>
              ); })}</ul>
            )}
          </Card>

          <Card className="lg:col-span-2" title="Product sales" subtitle="Best sellers by revenue this period" padded={false} actions={<Link to="/products" aria-label="All products" className="text-muted hover:text-ink"><ArrowUpRight className="size-4" /></Link>}>
            {isLoading ? <div className="p-5"><Skeleton className="h-48" /></div> : (
              <div className="overflow-x-auto px-2 pb-3"><table className="w-full text-sm">
                <thead><tr className="text-left text-[13px] text-muted"><th className="px-3 py-2 font-medium">Item</th><th className="px-3 py-2 text-right font-medium">Stock</th><th className="px-3 py-2 text-right font-medium">MRP</th><th className="px-3 py-2 text-right font-medium">Sale</th><th className="px-3 py-2 text-right font-medium">Price</th><th className="px-3 py-2 text-right font-medium">Items sold</th><th className="px-3 py-2 text-right font-medium">Revenue</th></tr></thead>
                <tbody>{data.topProducts.map((p: any) => { const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0; return (
                  <tr key={p.id} className="hover:bg-surface-2/60">
                    <td className="px-3 py-2"><Link to={`/products/${p.id}`} className="flex items-center gap-3 font-medium hover:text-brand">{p.image ? <img src={p.image} alt="" className="size-10 rounded-full bg-surface-2 object-cover" /> : <span className="size-10 rounded-full bg-surface-2" />}<span className="max-w-[260px] truncate">{p.name}</span></Link></td>
                    <td className={clsx("px-3 py-2 text-right tabular", p.stock <= 5 && "font-semibold text-amber-600")}>{num(p.stock)}</td>
                    <td className="px-3 py-2 text-right text-muted tabular">{p.mrp > p.price ? <s>{inr(p.mrp)}</s> : inr(p.mrp)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-600 tabular dark:text-emerald-400">{off ? `${off}%` : "–"}</td>
                    <td className="px-3 py-2 text-right tabular">{inr(p.price)}</td>
                    <td className="px-3 py-2 text-right tabular">{num(p.units)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular">{inr(p.revenue)}</td>
                  </tr>
                ); })}{data.topProducts.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted">No sales in this period</td></tr>}</tbody>
              </table></div>
            )}
          </Card>
        </div>

        {/* ---------- right ---------- */}
        <div className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          {/* dark card */}
          <Link to="/customers" className="block rounded-[22px] bg-[#1c1c20] p-5 text-white shadow-[var(--shadow)] dark:border dark:border-[var(--card-border)]">
            <p className="text-[15px] font-medium text-white/80">New customers</p>
            {isLoading ? <Skeleton className="mt-3 h-9 w-32 bg-white/10" /> : <>
              <p className="mt-2 flex items-baseline gap-2"><span className="text-[34px] font-semibold tracking-tight tabular">{num(k.customers.value)}</span><span className="text-emerald-400"><Change v={k.customers.change} /></span></p>
              <p className="text-[13px] text-white/60">{num(k.customers.buyers)} people bought · {vs}</p>
              <div className="mt-4 flex h-11 gap-1.5" role="img" aria-label={`Revenue paid online ${prepaidPct}%, cash on delivery ${100 - prepaidPct}%`}>
                <div className="flex items-center rounded-xl px-3 text-[13px] font-semibold" style={{ width: `${Math.max(prepaidPct, 18)}%`, background: "repeating-linear-gradient(135deg, rgba(255,255,255,.9) 0 3px, rgba(255,255,255,.18) 3px 8px)", color: "#16161a" }}><span className="rounded-md bg-white/90 px-1">{prepaidPct}%</span></div>
                <div className="flex flex-1 items-center justify-end rounded-xl bg-white px-3 text-[13px] font-semibold text-[#16161a]">{100 - prepaidPct}%</div>
              </div>
              <p className="mt-3 flex justify-between text-xs text-white/70"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full border border-white" />Paid online</span><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-white" />Cash on delivery</span></p>
            </>}
          </Link>

          {/* gradient revenue card */}
          <div className="rounded-[22px] p-5 text-white shadow-[var(--shadow)]" style={{ background: "linear-gradient(160deg, #6f66c4 0%, #9d90d8 45%, #dcb5a6 100%)" }}>
            <div className="flex items-center justify-between"><p className="text-[15px] font-medium text-white/90">Total revenue</p><Link to="/reports/revenue" aria-label="Revenue report" className="text-white/80 hover:text-white"><ArrowUpRight className="size-4" /></Link></div>
            {isLoading ? <Skeleton className="mt-3 h-9 w-32 bg-white/20" /> : <>
              <p className="mt-2 flex items-baseline gap-2"><span className="text-[34px] font-semibold tracking-tight tabular">{inrShort(k.revenue.value)}</span><Change v={k.revenue.change} light /></p>
              <p className="text-[13px] text-white/75">Avg. order {inr(k.aov.value)} · {vs}</p>
              <div className="mt-3 h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={miniRevenue} margin={{ top: 6, right: 0, left: 0, bottom: 0 }} barCategoryGap="22%">
                    <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,.8)", fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                    <Tooltip content={<MiniTip money />} cursor={false} />
                    <ReferenceLine y={avgRevenue} stroke="rgba(255,255,255,.85)" strokeDasharray="4 4" />
                    <Bar dataKey="revenue" radius={[6, 6, 6, 6]}>{miniRevenue.map((_, i) => <Cell key={i} fill={i === peak ? "#16161a" : "rgba(255,255,255,.92)"} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-1 text-[11px] text-white/75">Dashed line: average · dark bar: best {buckets.length > 31 ? "period" : "day"}</p>
            </>}
          </div>

          {/* peach orders card */}
          <div className="rounded-[22px] bg-[linear-gradient(180deg,#f5e3d8_0%,#fbf2ec_55%,#ffffff_100%)] p-5 shadow-[var(--shadow)] dark:bg-[linear-gradient(180deg,#3a2b25_0%,#211c1a_100%)] dark:border dark:border-[var(--card-border)]">
            <div className="flex items-center justify-between"><p className="text-[15px] font-medium text-muted">Total orders</p><Link to="/orders" aria-label="All orders" className="text-muted hover:text-ink"><ArrowUpRight className="size-4" /></Link></div>
            {isLoading ? <Skeleton className="mt-3 h-9 w-32" /> : <>
              <p className="mt-2 flex items-baseline gap-2"><span className="text-[34px] font-semibold tracking-tight tabular">{num(k.orders.value)}</span><Change v={k.orders.change} /></p>
              <p className="text-[13px] text-muted">{k.checkoutSuccess.value}% of checkouts paid · {vs}</p>
              <div className="mt-3 h-[110px] text-ink">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={buckets} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <XAxis dataKey="label" tick={{ fill: "var(--axis)", fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={30} />
                    <Tooltip content={<MiniTip />} cursor={{ stroke: "var(--axis)", strokeDasharray: "3 3" }} />
                    <Line type="monotone" dataKey="orders" stroke="currentColor" strokeWidth={2} dot={false} activeDot={{ r: 5, fill: "currentColor", stroke: "var(--surface)", strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>}
          </div>

          <button onClick={() => download("/reports/sales", { ...r.params, format: "csv" }, "bloom-sales-report.csv").catch(() => toast.error("Export failed"))}
            className="flex h-14 items-center justify-center gap-2 rounded-[18px] bg-[#16161a] text-sm font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#16161a]">
            <Download className="size-4" />Export statistics
          </button>
        </div>
      </div>

      {/* ---------- operations ---------- */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Order pipeline" subtitle="Open orders by stage, right now" actions={<Link to="/fulfilment" className="text-[13px] font-semibold text-brand">Open board</Link>}>
          {isLoading ? <Skeleton className="h-48" /> : (
            <ul className="space-y-0.5">{data.pipeline.map((p: any) => <li key={p.key}><Link to={`/orders?status=${p.key}`} className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-sm hover:bg-surface-2"><span>{p.label}</span><b className="tabular">{p.count}</b></Link></li>)}</ul>
          )}
        </Card>
        <Card title="Inventory" actions={<Link to="/inventory" className="text-[13px] font-semibold text-brand">Stock levels</Link>}>
          {isLoading ? <Skeleton className="h-48" /> : (
            <>
              <div className="mb-4 grid grid-cols-3 gap-2 text-center">
                {[[data.inventory.onHand, "On hand"], [data.inventory.reserved, "Reserved"], [data.lowStock.out, "Out of stock"]].map(([v, l]) => <div key={l} className="rounded-2xl bg-surface-2 p-2.5"><p className="text-lg font-semibold tabular">{num(v)}</p><p className="text-[11px] font-medium text-muted">{l}</p></div>)}
              </div>
              <p className="mb-2 text-[13px] font-semibold">Low stock</p>
              <ul className="space-y-1.5 text-sm">{data.lowStock.items.slice(0, 5).map((l: any) => <li key={l.variantId} className="flex justify-between gap-2"><Link to={`/products/${l.productId}`} className="truncate hover:text-brand">{l.name}</Link><Badge status={l.available <= 0 ? "out" : "low_stock"}>{l.available <= 0 ? "Out" : `${l.available} left`}</Badge></li>)}</ul>
            </>
          )}
        </Card>
        <Card title="Payments & refunds">
          {isLoading ? <Skeleton className="h-48" /> : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2"><div className="rounded-2xl bg-surface-2 p-3"><p className="text-[12px] font-medium text-muted">Refunded</p><p className="text-lg font-semibold tabular">{inr(k.refunds.value)}</p></div><div className="rounded-2xl bg-surface-2 p-3"><p className="text-[12px] font-medium text-muted">Checkouts paid</p><p className="text-lg font-semibold tabular">{k.checkoutSuccess.value}%</p></div></div>
              <RankBars money items={methods.map(m => ({ ...m, name: m.name === "cod" ? "Cash on delivery" : m.name === "net" ? "Net banking" : m.name.toUpperCase() }))} />
            </div>
          )}
        </Card>
      </div>

      <Card title="Recent orders" className="mt-4" padded={false} actions={<Link to="/orders" className="text-[13px] font-semibold text-brand">View all</Link>}>
        {isLoading ? <div className="p-5"><Skeleton className="h-40" /></div> : (
          <div className="overflow-x-auto px-2 pb-3"><table className="w-full text-sm">
            <thead><tr className="text-left text-[13px] text-muted"><th className="px-3 py-2 font-medium">Order</th><th className="px-3 py-2 font-medium">Customer</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Placed</th><th className="px-3 py-2 text-right font-medium">Total</th></tr></thead>
            <tbody>{data.recentOrders.map((o: any) => (
              <tr key={o.id} className="hover:bg-surface-2/60"><td className="px-3 py-2.5"><Link to={`/orders/${o.id}`} className="font-semibold hover:text-brand">{o.number}</Link></td><td className="px-3 py-2.5">{o.customer}</td><td className="px-3 py-2.5"><Badge status={o.status}>{ORDER_LABELS[o.status]}</Badge></td><td className="px-3 py-2.5 text-muted">{ago(o.placedAt)}</td><td className="px-3 py-2.5 text-right font-semibold tabular">{inr(o.total)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}

/* Sales analytics: pale lavender bars on a hatched track; hovering a bar darkens it and shows the value. */
function BucketBars({ data }: { data: (Row & { label: string })[] }) {
  if (!data.some(d => d.revenue)) return <p className="grid h-[260px] place-items-center text-sm text-muted">No sales in this period</p>;
  return <TrendChart kind="bar" height={260} data={data} x="label" y={["revenue"]} money labels={{ revenue: "Revenue" }} />;
}
