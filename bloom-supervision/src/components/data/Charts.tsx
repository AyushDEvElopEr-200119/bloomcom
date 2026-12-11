import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Skeleton, clsx } from "@/components/ui";
import { inr, inrShort, num } from "@/lib/format";

/* Chart rules (dataviz skill): one axis, thin marks, recessive grid, hover tooltip on every chart,
   a single series needs no legend (the card title names it), 2+ series get a legend. */
const axis = { stroke: "var(--axis)", fontSize: 11, tickLine: false, axisLine: false } as const;
const fmt = (money?: boolean) => (v: number) => (money ? inrShort(v) : num(v));
const shortDate = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : /^\d{4}-\d{2}$/.test(d) ? new Date(d + "-01").toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) : d);

function Tip({ active, payload, label, money, labels }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-[#16161a] px-3 py-2 text-xs text-white shadow-lg dark:bg-white dark:text-[#16161a]">
      <p className="mb-1 font-semibold opacity-70">{shortDate(String(label))}</p>
      {payload.map((p: any) => <p key={p.dataKey} className="flex items-center gap-2 font-semibold"><span className="size-2 rounded-full" style={{ background: p.color }} />{labels?.[p.dataKey] ?? p.name}: <span className="tabular">{money ? inr(p.value) : num(p.value)}</span></p>)}
    </div>
  );
}

/* diagonal hatch used as the "track" behind single-series bars */
export const Hatch = ({ id = "viz-hatch" }: { id?: string }) => (
  <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="var(--surface)" /><line x1="0" y1="0" x2="0" y2="7" stroke="var(--viz-hatch)" strokeWidth="3" /></pattern>
);

export function TrendChart({ data, x, y, money, height = 260, labels, kind = "area" }: { data: any[]; x: string; y: string[]; money?: boolean; height?: number; labels?: Record<string, string>; kind?: "area" | "bar" }) {
  const colours = y.length === 1 ? [kind === "bar" ? "var(--viz-soft)" : "var(--series-1)"] : ["var(--series-1)", "var(--series-2)"];
  const common = { data, margin: { top: 8, right: 8, left: 0, bottom: 0 } };
  const grid = <CartesianGrid stroke="var(--grid)" vertical={false} />;
  const xa = <XAxis dataKey={x} {...axis} tickFormatter={shortDate} minTickGap={24} />;
  const ya = <YAxis {...axis} tickFormatter={fmt(money)} width={56} />;
  const tip = <Tooltip content={<Tip money={money} labels={labels} />} cursor={kind === "bar" ? false : { stroke: "var(--axis)", strokeDasharray: "3 3" }} />;
  const legend = y.length > 1 ? <Legend iconType="circle" iconSize={8} formatter={(v: string) => <span className="text-xs font-semibold text-ink">{labels?.[v] ?? v}</span>} /> : null;
  return (
    <ResponsiveContainer width="100%" height={height}>
      {kind === "bar" ? (
        <BarChart {...common} barCategoryGap="22%">
          <defs><Hatch /></defs>
          {grid}{xa}{ya}{tip}{legend}
          {y.map((k, i) => <Bar key={k} dataKey={k} name={labels?.[k] ?? k} fill={colours[i]} radius={[8, 8, 8, 8]} maxBarSize={36} background={y.length === 1 ? { fill: "url(#viz-hatch)", radius: 8 } : undefined} activeBar={y.length === 1 ? { fill: "var(--series-1)" } : undefined} />)}
        </BarChart>
      ) : (
        <AreaChart {...common}>
          <defs>{y.map((k, i) => <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colours[i]} stopOpacity={0.18} /><stop offset="100%" stopColor={colours[i]} stopOpacity={0} /></linearGradient>)}</defs>
          {grid}{xa}{ya}{tip}{legend}
          {y.map((k, i) => <Area key={k} type="monotone" dataKey={k} name={labels?.[k] ?? k} stroke={colours[i]} strokeWidth={2} fill={`url(#g-${k})`} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} dot={false} />)}
        </AreaChart>
      )}
    </ResponsiveContainer>
  );
}

/* Ranked magnitudes as horizontal bars (instead of a pie): direct value labels, one hue. */
export function RankBars({ items, money, empty = "No data for this period" }: { items: { name: string; value: number; href?: string }[]; money?: boolean; empty?: string }) {
  const max = Math.max(1, ...items.map(i => i.value)); const total = items.reduce((s, i) => s + i.value, 0);
  if (!items.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map(i => (
        <li key={i.name} title={`${i.name}: ${money ? inr(i.value) : num(i.value)} (${total ? Math.round((i.value / total) * 100) : 0}%)`}>
          <div className="mb-1 flex justify-between gap-3 text-[13px]"><span className="truncate font-semibold capitalize">{i.name}</span><span className="tabular text-muted">{money ? inr(i.value) : num(i.value)}</span></div>
          <div className="h-2.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-[var(--series-1)]" style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function StatCard({ label, value, change, hint, icon, loading, to }: { label: string; value: ReactNode; change?: number; hint?: ReactNode; icon?: ReactNode; loading?: boolean; to?: string }) {
  const body = (
    <>
      <div className="flex items-center justify-between text-[14px] font-medium text-muted">{label}{icon && <span className="grid size-8 place-items-center rounded-full bg-surface-2 text-ink">{icon}</span>}</div>
      {loading ? <Skeleton className="mt-2 h-8 w-28" /> : <p className="mt-2 text-[28px] font-semibold tracking-tight tabular">{value}</p>}
      {(change !== undefined || hint) && !loading && (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
          {change !== undefined && <span className={clsx("inline-flex items-center rounded-full px-1.5 py-0.5 font-bold", change >= 0 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400")}>{change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}{Math.abs(change)}%</span>}
          {hint}
        </p>
      )}
    </>
  );
  return to ? <Link to={to} className="card block p-5 transition-shadow hover:shadow-md">{body}</Link> : <div className="card p-5">{body}</div>;
}
