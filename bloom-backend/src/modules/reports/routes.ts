import { Router, type Request } from "express";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest } from "../../lib/http.js";
import { jp } from "../../lib/json.js";
import { ORDER_LABELS } from "../../lib/constants.js";
import { toCsv, sendCsv } from "../../lib/csv.js";
import { can } from "../../middleware/auth.js";

const DAY = 864e5;
const SALE = { notIn: ["cancelled", "failed"] };
const dayKey = (d: Date) => new Date(d.getTime() + 5.5 * 36e5).toISOString().slice(0, 10); // IST calendar day
const monthKey = (d: Date) => dayKey(d).slice(0, 7);

/* ?range=7d|30d|90d|12m or ?from=&to= ; also returns the previous period of equal length */
export function range(req: Request) {
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const r = String(req.query.range || "30d");
  const days = req.query.from ? Math.max(1, Math.ceil((+to - +new Date(String(req.query.from))) / DAY)) : r === "7d" ? 7 : r === "90d" ? 90 : r === "12m" ? 365 : r === "today" ? 1 : 30;
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(+to - days * DAY);
  if (isNaN(+from) || isNaN(+to) || from > to) throw badRequest("Invalid date range");
  return { from, to, days, prevFrom: new Date(+from - days * DAY), prevTo: from };
}
const pct = (a: number, b: number) => (b ? +(((a - b) / b) * 100).toFixed(1) : a ? 100 : 0);
const days = (from: Date, n: number) => Array.from({ length: n }, (_, i) => dayKey(new Date(+from + (i + 1) * DAY)));

/* adds photo, price, MRP and available stock to the top-products rows (display only) */
async function withProductInfo<T extends { id: number }>(rows: T[]) {
  const info = await prisma.product.findMany({ where: { id: { in: rows.map(r => r.id) } }, select: { id: true, price: true, mrp: true, images: { orderBy: { position: "asc" }, take: 1, select: { url: true } }, variants: { select: { inventory: { select: { onHand: true, reserved: true } } } } } });
  return rows.map(r => { const p = info.find(x => x.id === r.id); return { ...r, image: p?.images[0]?.url ?? null, price: p?.price ?? 0, mrp: p?.mrp ?? 0, stock: p ? p.variants.flatMap(v => v.inventory).reduce((s, i) => s + i.onHand - i.reserved, 0) : 0 }; });
}

/* ================= dashboard ================= */
export const dashboard = Router();
dashboard.get("/", can("dashboard:view"), ah(async (req, res) => {
  const { from, to, days: n, prevFrom, prevTo } = range(req);
  const [orders, prev, newCust, prevCust, allPeriod, refunds, lowStock, recent, statusGroups, openTickets, pendingReturns, stockAgg] = await Promise.all([
    prisma.order.findMany({ where: { placedAt: { gte: from, lte: to }, status: SALE }, include: { items: { include: { variant: { include: { product: { include: { category: { include: { parent: true } } } } } } } } } }),
    prisma.order.findMany({ where: { placedAt: { gte: prevFrom, lt: prevTo }, status: SALE }, select: { total: true, customerId: true } }),
    prisma.customer.count({ where: { createdAt: { gte: from, lte: to } } }),
    prisma.customer.count({ where: { createdAt: { gte: prevFrom, lt: prevTo } } }),
    prisma.order.count({ where: { placedAt: { gte: from, lte: to } } }),
    prisma.refund.aggregate({ where: { createdAt: { gte: from, lte: to }, status: "completed" }, _sum: { amount: true } }),
    prisma.inventoryItem.findMany({ include: { variant: { include: { product: { select: { name: true, id: true } } } }, warehouse: { select: { code: true } } } }),
    prisma.order.findMany({ orderBy: { placedAt: "desc" }, take: 8, include: { customer: { select: { name: true } }, items: { take: 3, select: { image: true, name: true } } } }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
    prisma.ticket.count({ where: { status: { in: ["open", "pending"] } } }),
    prisma.returnRequest.count({ where: { status: { in: ["requested", "approved", "pickup_scheduled", "picked_up", "received"] } } }),
    prisma.inventoryItem.aggregate({ _sum: { onHand: true, reserved: true } }),
  ]);
  const revenue = orders.reduce((s, o) => s + o.total, 0), prevRevenue = prev.reduce((s, o) => s + o.total, 0);
  const aov = orders.length ? Math.round(revenue / orders.length) : 0, prevAov = prev.length ? Math.round(prevRevenue / prev.length) : 0;
  const buyers = new Set(orders.map(o => o.customerId)).size;

  const byDay = new Map(days(from, n).map(d => [d, { date: d, revenue: 0, orders: 0, customers: 0 }]));
  for (const o of orders) { const r = byDay.get(dayKey(o.placedAt)); if (r) { r.revenue += o.total; r.orders++; } }
  for (const c of await prisma.customer.findMany({ where: { createdAt: { gte: from, lte: to } }, select: { createdAt: true } })) { const r = byDay.get(dayKey(c.createdAt)); if (r) r.customers++; }

  const prod = new Map<number, { id: number; name: string; units: number; revenue: number }>();
  const cats = new Map<string, number>(); const methods = new Map<string, number>();
  for (const o of orders) {
    methods.set(o.paymentMethod, (methods.get(o.paymentMethod) ?? 0) + o.total);
    for (const i of o.items) {
      const p = i.variant?.product; if (!p) continue;
      const row = prod.get(p.id) ?? { id: p.id, name: p.name, units: 0, revenue: 0 }; row.units += i.qty; row.revenue += i.price * i.qty; prod.set(p.id, row);
      const cat = p.category?.parent?.name ?? p.category?.name ?? "Other"; cats.set(cat, (cats.get(cat) ?? 0) + i.price * i.qty);
    }
  }
  // low stock, per variant across warehouses
  const perVariant = new Map<number, any>();
  for (const i of lowStock) { const v = perVariant.get(i.variantId) ?? { variantId: i.variantId, sku: i.variant.sku, name: `${i.variant.product.name} (${i.variant.title})`, productId: i.variant.product.id, available: 0, lowStockAt: i.variant.lowStockAt }; v.available += i.onHand - i.reserved; perVariant.set(i.variantId, v); }
  const lows = [...perVariant.values()].filter(v => v.available <= v.lowStockAt).sort((a, b) => a.available - b.available);
  const counts = Object.fromEntries(statusGroups.map(g => [g.status, g._count]));

  res.json({
    range: { from, to, days: n },
    kpis: {
      revenue: { value: revenue, change: pct(revenue, prevRevenue) },
      orders: { value: orders.length, change: pct(orders.length, prev.length) },
      aov: { value: aov, change: pct(aov, prevAov) },
      customers: { value: newCust, change: pct(newCust, prevCust), buyers },
      checkoutSuccess: { value: allPeriod ? +((orders.length / allPeriod) * 100).toFixed(1) : 0, note: "Paid orders ÷ all orders placed (no site-traffic data is collected)" },
      refunds: { value: refunds._sum.amount ?? 0 },
    },
    series: [...byDay.values()],
    topProducts: await withProductInfo([...prod.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6)),
    categories: [...cats.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    paymentMethods: [...methods.entries()].map(([name, value]) => ({ name, value })),
    recentOrders: recent.map(o => ({ id: o.id, number: o.number, customer: o.customer?.name ?? "Guest", total: o.total, status: o.status, paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod, placedAt: o.placedAt, items: o.items })),
    lowStock: { count: lows.length, out: lows.filter(l => l.available <= 0).length, items: lows.slice(0, 8) },
    inventory: { onHand: stockAgg._sum.onHand ?? 0, reserved: stockAgg._sum.reserved ?? 0, skus: perVariant.size },
    pipeline: ["placed", "payment_verified", "confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit", "out_for_delivery"].map(s => ({ key: s, label: ORDER_LABELS[s], count: counts[s] ?? 0 })),
    attention: { toConfirm: (counts.placed ?? 0) + (counts.payment_verified ?? 0), toFulfil: ["confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship"].reduce((s, k) => s + (counts[k] ?? 0), 0), openTickets, pendingReturns, pendingRefunds: await prisma.refund.count({ where: { status: { in: ["pending", "processing"] } } }), pendingReviews: await prisma.review.count({ where: { status: "pending" } }) },
  });
}));

/* ================= reports ================= */
type Report = { title: string; columns: { key: string; label: string; money?: boolean }[]; rows: Record<string, any>[]; summary?: Record<string, number | string>; chart?: { x: string; y: string[] } };
const builders: Record<string, (from: Date, to: Date) => Promise<Report>> = {
  async sales(from, to) {
    const os = await prisma.order.findMany({ where: { placedAt: { gte: from, lte: to }, status: SALE } });
    const m = new Map<string, any>();
    for (const o of os) { const k = dayKey(o.placedAt); const r = m.get(k) ?? { date: k, orders: 0, gross: 0, discounts: 0, shipping: 0, net: 0 }; r.orders++; r.gross += o.subtotal; r.discounts += o.discount + o.pointsUsed; r.shipping += o.shippingFee + o.codFee; r.net += o.total; m.set(k, r); }
    const rows = [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
    return { title: "Sales by day", chart: { x: "date", y: ["net"] }, columns: [{ key: "date", label: "Date" }, { key: "orders", label: "Orders" }, { key: "gross", label: "Gross sales", money: true }, { key: "discounts", label: "Discounts", money: true }, { key: "shipping", label: "Shipping & COD fees", money: true }, { key: "net", label: "Net sales", money: true }], rows, summary: { orders: os.length, net: rows.reduce((s, r) => s + r.net, 0) } };
  },
  async revenue(from, to) {
    const [os, rf] = await Promise.all([prisma.order.findMany({ where: { placedAt: { gte: from, lte: to }, status: SALE } }), prisma.refund.findMany({ where: { createdAt: { gte: from, lte: to }, status: "completed" } })]);
    const m = new Map<string, any>(); const row = (k: string) => m.get(k) ?? { month: k, revenue: 0, refunds: 0, net: 0 };
    for (const o of os) { const r = row(monthKey(o.placedAt)); r.revenue += o.total; m.set(r.month, r); }
    for (const x of rf) { const r = row(monthKey(x.createdAt)); r.refunds += x.amount; m.set(r.month, r); }
    const rows = [...m.values()].map(r => ({ ...r, net: r.revenue - r.refunds })).sort((a, b) => a.month.localeCompare(b.month));
    return { title: "Revenue by month", chart: { x: "month", y: ["revenue", "net"] }, columns: [{ key: "month", label: "Month" }, { key: "revenue", label: "Revenue", money: true }, { key: "refunds", label: "Refunds", money: true }, { key: "net", label: "Net revenue", money: true }], rows };
  },
  async orders(from, to) {
    const g = await prisma.order.groupBy({ by: ["status"], where: { placedAt: { gte: from, lte: to } }, _count: true, _sum: { total: true } });
    const all = g.reduce((s, x) => s + x._count, 0);
    return { title: "Orders by status", chart: { x: "status", y: ["orders"] }, columns: [{ key: "status", label: "Status" }, { key: "orders", label: "Orders" }, { key: "share", label: "Share %" }, { key: "value", label: "Value", money: true }], rows: g.map(x => ({ status: ORDER_LABELS[x.status] ?? x.status, orders: x._count, share: all ? +((x._count / all) * 100).toFixed(1) : 0, value: x._sum.total ?? 0 })).sort((a, b) => b.orders - a.orders), summary: { orders: all } };
  },
  async products(from, to) {
    const items = await prisma.orderItem.findMany({ where: { order: { placedAt: { gte: from, lte: to }, status: SALE } }, include: { variant: { include: { product: { select: { id: true, name: true, costPrice: true } } } } } });
    const m = new Map<number, any>();
    for (const i of items) { const p = i.variant?.product; if (!p) continue; const r = m.get(p.id) ?? { product: p.name, units: 0, revenue: 0, cost: 0, returned: 0 }; r.units += i.qty; r.revenue += i.price * i.qty; r.cost += (p.costPrice || Math.round(i.price * 0.55)) * i.qty; r.returned += i.returned; m.set(p.id, r); }
    return { title: "Product performance", chart: { x: "product", y: ["revenue"] }, columns: [{ key: "product", label: "Product" }, { key: "units", label: "Units sold" }, { key: "revenue", label: "Revenue", money: true }, { key: "margin", label: "Gross margin", money: true }, { key: "returned", label: "Units returned" }], rows: [...m.values()].map(r => ({ ...r, margin: r.revenue - r.cost })).sort((a, b) => b.revenue - a.revenue) };
  },
  async inventory() {
    const inv = await prisma.inventoryItem.findMany({ include: { variant: { include: { product: { include: { category: { include: { parent: true } } } } } } } });
    const m = new Map<string, any>();
    for (const i of inv) { const p = i.variant.product; const k = p.category?.parent?.name ?? p.category?.name ?? "Uncategorised"; const r = m.get(k) ?? { category: k, units: 0, reserved: 0, value: 0, retail: 0 }; r.units += i.onHand; r.reserved += i.reserved; r.value += i.onHand * (p.costPrice || Math.round(p.price * 0.55)); r.retail += i.onHand * p.price; m.set(k, r); }
    return { title: "Stock value by category", chart: { x: "category", y: ["value"] }, columns: [{ key: "category", label: "Category" }, { key: "units", label: "Units on hand" }, { key: "reserved", label: "Reserved" }, { key: "value", label: "Value at cost", money: true }, { key: "retail", label: "Value at retail", money: true }], rows: [...m.values()].sort((a, b) => b.value - a.value) };
  },
  async customers(from, to) {
    const [cs, os] = await Promise.all([prisma.customer.findMany({ where: { createdAt: { gte: from, lte: to } }, select: { createdAt: true } }), prisma.order.findMany({ where: { placedAt: { lte: to }, status: SALE }, select: { customerId: true, placedAt: true }, orderBy: { placedAt: "asc" } })]);
    const first = new Map<number, Date>(); for (const o of os) if (o.customerId && !first.has(o.customerId)) first.set(o.customerId, o.placedAt);
    const m = new Map<string, any>(); const row = (k: string) => m.get(k) ?? { month: k, signups: 0, firstTime: 0, returning: 0 };
    for (const c of cs) { const r = row(monthKey(c.createdAt)); r.signups++; m.set(r.month, r); }
    for (const o of os.filter(o => o.placedAt >= from)) { const r = row(monthKey(o.placedAt)); if (o.customerId && +first.get(o.customerId)! === +o.placedAt) r.firstTime++; else r.returning++; m.set(r.month, r); }
    return { title: "Customers by month", chart: { x: "month", y: ["firstTime", "returning"] }, columns: [{ key: "month", label: "Month" }, { key: "signups", label: "Sign-ups" }, { key: "firstTime", label: "First-time orders" }, { key: "returning", label: "Repeat orders" }], rows: [...m.values()].sort((a, b) => a.month.localeCompare(b.month)) };
  },
  async payments(from, to) {
    const os = await prisma.order.findMany({ where: { placedAt: { gte: from, lte: to } } });
    const m = new Map<string, any>();
    for (const o of os) { const r = m.get(o.paymentMethod) ?? { method: o.paymentMethod.toUpperCase(), orders: 0, failed: 0, value: 0 }; r.orders++; if (o.status === "failed") r.failed++; else if (o.status !== "cancelled") r.value += o.total; m.set(o.paymentMethod, r); }
    return { title: "Payments by method", chart: { x: "method", y: ["value"] }, columns: [{ key: "method", label: "Method" }, { key: "orders", label: "Orders" }, { key: "failed", label: "Failed" }, { key: "successRate", label: "Success %" }, { key: "value", label: "Collected value", money: true }], rows: [...m.values()].map(r => ({ ...r, successRate: +(((r.orders - r.failed) / r.orders) * 100).toFixed(1) })) };
  },
  async tax(from, to) {
    const items = await prisma.orderItem.findMany({ where: { order: { placedAt: { gte: from, lte: to }, status: SALE } }, include: { variant: { include: { product: { select: { taxRate: true } } } } } });
    const m = new Map<number, any>();
    for (const i of items) { const rate = i.variant?.product.taxRate ?? 18; const gross = i.price * i.qty; const taxable = Math.round(gross / (1 + rate / 100)); const r = m.get(rate) ?? { rate: `${rate}%`, taxable: 0, tax: 0, gross: 0 }; r.taxable += taxable; r.tax += gross - taxable; r.gross += gross; m.set(rate, r); }
    return { title: "GST by rate", columns: [{ key: "rate", label: "GST rate" }, { key: "taxable", label: "Taxable value", money: true }, { key: "tax", label: "GST", money: true }, { key: "gross", label: "Gross", money: true }], rows: [...m.values()] };
  },
  async shipping(from, to) {
    const ss = await prisma.shipment.findMany({ where: { createdAt: { gte: from, lte: to }, type: "forward" }, include: { courier: true } });
    const m = new Map<string, any>();
    for (const s of ss) { const k = s.courier?.name ?? "Unassigned"; const r = m.get(k) ?? { courier: k, shipments: 0, delivered: 0, exceptions: 0, days: 0 }; r.shipments++; if (s.status === "delivered") { r.delivered++; r.days += (+s.updatedAt - +s.createdAt) / DAY; } if (["exception", "failed", "rto"].includes(s.status) || s.attempts) r.exceptions++; m.set(k, r); }
    return { title: "Courier performance", chart: { x: "courier", y: ["shipments", "delivered"] }, columns: [{ key: "courier", label: "Courier" }, { key: "shipments", label: "Shipments" }, { key: "delivered", label: "Delivered" }, { key: "exceptions", label: "Exceptions" }, { key: "avgDays", label: "Avg. days to deliver" }], rows: [...m.values()].map(r => ({ ...r, avgDays: r.delivered ? +(r.days / r.delivered).toFixed(1) : "-", days: undefined })) };
  },
  async returns(from, to) {
    const rs = await prisma.returnRequest.findMany({ where: { createdAt: { gte: from, lte: to } } });
    const m = new Map<string, any>();
    for (const x of rs) { const r = m.get(x.reason) ?? { reason: x.reason, returns: 0, exchanges: 0, value: 0 }; if (x.type === "exchange") r.exchanges++; else r.returns++; r.value += x.amount; m.set(x.reason, r); }
    return { title: "Returns by reason", chart: { x: "reason", y: ["returns", "exchanges"] }, columns: [{ key: "reason", label: "Reason" }, { key: "returns", label: "Returns" }, { key: "exchanges", label: "Exchanges" }, { key: "value", label: "Value", money: true }], rows: [...m.values()].sort((a, b) => b.value - a.value) };
  },
  async "profit-loss"(from, to) {
    const [os, items, rf] = await Promise.all([
      prisma.order.findMany({ where: { placedAt: { gte: from, lte: to }, status: SALE } }),
      prisma.orderItem.findMany({ where: { order: { placedAt: { gte: from, lte: to }, status: SALE } }, include: { variant: { include: { product: { select: { costPrice: true } } } } } }),
      prisma.refund.aggregate({ where: { createdAt: { gte: from, lte: to }, status: "completed" }, _sum: { amount: true } }),
    ]);
    const gross = os.reduce((s, o) => s + o.subtotal, 0), discounts = os.reduce((s, o) => s + o.discount + o.pointsUsed, 0), fees = os.reduce((s, o) => s + o.shippingFee + o.codFee, 0), tax = os.reduce((s, o) => s + o.tax, 0);
    const cogs = items.reduce((s, i) => s + (i.variant?.product.costPrice || Math.round(i.price * 0.55)) * i.qty, 0);
    const refunds = rf._sum.amount ?? 0; const gateway = Math.round(os.filter(o => o.paymentMethod !== "cod").reduce((s, o) => s + o.total, 0) * 0.02);
    const shippingCost = Math.round(os.length * 65);
    const lines: [string, number][] = [["Gross sales", gross], ["Discounts & points", -discounts], ["Shipping & COD fees charged", fees], ["Refunds", -refunds], ["GST collected (payable)", -tax], ["Net revenue", gross - discounts + fees - refunds - tax], ["Cost of goods sold", -cogs], ["Gateway fees (est. 2%)", -gateway], ["Courier costs (est. ₹65/order)", -shippingCost]];
    const profit = gross - discounts + fees - refunds - tax - cogs - gateway - shippingCost;
    lines.push(["Gross profit", profit]);
    return { title: "Profit & loss (estimated)", columns: [{ key: "line", label: "Line" }, { key: "amount", label: "Amount", money: true }], rows: lines.map(([line, amount]) => ({ line, amount })), summary: { margin: gross ? `${((profit / gross) * 100).toFixed(1)}%` : "0%", note: "Courier and gateway costs are estimates: no live integrations." } };
  },
};
export const REPORT_KINDS = Object.keys(builders);
export const reports = Router();
reports.get("/", can("reports:view"), (_req, res) => res.json({ kinds: REPORT_KINDS }));
reports.get("/:kind", can("reports:view"), ah(async (req, res) => {
  const b = builders[req.params.kind]; if (!b) throw badRequest("Unknown report");
  const { from, to } = range(req); const rep = await b(from, to);
  if (req.query.format === "csv") return sendCsv(res, `bloom-${req.params.kind}-report.csv`, toCsv(rep.rows, rep.columns.map(c => c.key)));
  res.json({ ...rep, from, to });
}));
void jp;
