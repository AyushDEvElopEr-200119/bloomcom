import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { ah, listQuery, paged } from "../../lib/http.js";
import { toCsv, sendCsv } from "../../lib/csv.js";
import { can } from "../../middleware/auth.js";
import { GST_STATES, sameState } from "../../lib/constants.js";
import { getSetting } from "../../lib/settings.js";

/* Finance views. Gateways are not connected: transactions come from orders, and
   settlements are estimated from successful payments minus a demo gateway fee. */
export const payments = Router();
const GATEWAY_FEE = 0.02;

payments.get("/transactions", can("payments:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "amount"], "createdAt"); const where: any = {};
  if (lq.q) where.OR = [{ ref: { contains: lq.q } }, { order: { number: { contains: lq.q } } }];
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.type) where.type = String(req.query.type);
  if (req.query.method) where.method = String(req.query.method);
  if (req.query.gateway) where.gateway = String(req.query.gateway);
  if (lq.from || lq.to) where.createdAt = { ...(lq.from ? { gte: lq.from } : {}), ...(lq.to ? { lte: lq.to } : {}) };
  const [rows, total, sums] = await Promise.all([
    prisma.transaction.findMany({ where, include: { order: { select: { id: true, number: true, customer: { select: { name: true } } } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }),
    prisma.transaction.count({ where }),
    prisma.transaction.groupBy({ by: ["status", "type"], where, _sum: { amount: true }, _count: true }),
  ]);
  res.json({ ...paged(rows, total, lq), sums });
}));
payments.get("/transactions/export", can("payments:view"), ah(async (_req, res) => {
  const rows = await prisma.transaction.findMany({ include: { order: { select: { number: true } } }, orderBy: { createdAt: "desc" } });
  sendCsv(res, "bloom-transactions.csv", toCsv(rows.map(t => ({ ref: t.ref, order: t.order.number, type: t.type, gateway: t.gateway, method: t.method, amount: t.amount, status: t.status, at: t.createdAt }))));
}));

payments.get("/cod", can("payments:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["placedAt", "total"], "placedAt");
  const where: any = { paymentMethod: "cod", status: { notIn: ["cancelled", "failed"] } };
  if (lq.status === "pending") where.paymentStatus = "pending"; else if (lq.status === "collected") where.paymentStatus = "paid"; else if (lq.status === "remitted") where.paymentStatus = "reconciled";
  const [rows, total, g] = await Promise.all([
    prisma.order.findMany({ where, include: { customer: { select: { name: true } }, shipments: { include: { courier: { select: { name: true } } } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["paymentStatus"], where: { paymentMethod: "cod", status: { notIn: ["cancelled", "failed"] } }, _sum: { total: true }, _count: true }),
  ]);
  const sum = (s: string) => g.find(x => x.paymentStatus === s)?._sum.total ?? 0;
  res.json({ ...paged(rows.map(o => ({ id: o.id, number: o.number, customer: o.customer?.name, total: o.total, status: o.status, paymentStatus: o.paymentStatus, courier: o.shipments[0]?.courier?.name, placedAt: o.placedAt })), total, lq), summary: { toCollect: sum("pending"), collected: sum("paid"), remitted: sum("reconciled") } });
}));

payments.get("/invoices", can("payments:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "amount"], "createdAt"); const where: any = {};
  if (lq.q) where.OR = [{ number: { contains: lq.q } }, { order: { number: { contains: lq.q } } }];
  const [rows, total] = await Promise.all([prisma.invoice.findMany({ where, include: { order: { select: { id: true, number: true, status: true, customer: { select: { name: true } } } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.invoice.count({ where })]);
  res.json(paged(rows, total, lq));
}));
payments.get("/credit-notes", can("payments:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "amount"], "createdAt"); const where: any = {};
  if (lq.q) where.OR = [{ number: { contains: lq.q } }, { refund: { number: { contains: lq.q } } }];
  const [rows, total] = await Promise.all([prisma.creditNote.findMany({ where, include: { refund: { include: { order: { select: { id: true, number: true } } } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.creditNote.count({ where })]);
  res.json(paged(rows, total, lq));
}));

/* weekly settlement estimate per gateway */
payments.get("/settlements", can("payments:view"), ah(async (_req, res) => {
  const tx = await prisma.transaction.findMany({ where: { status: "success" }, orderBy: { createdAt: "desc" } });
  const map = new Map<string, any>();
  for (const t of tx) {
    const d = new Date(t.createdAt); const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
    const key = `${t.gateway}|${monday.toISOString().slice(0, 10)}`;
    const row = map.get(key) ?? { id: key, gateway: t.gateway, week: monday.toISOString().slice(0, 10), payments: 0, refunds: 0, count: 0 };
    if (t.type === "refund") row.refunds += t.amount; else row.payments += t.amount; row.count++;
    map.set(key, row);
  }
  const weekAgo = Date.now() - 7 * 864e5;
  const data = [...map.values()].map(r => { const fees = r.gateway === "cod" ? Math.round(r.payments * 0.015) : Math.round(r.payments * GATEWAY_FEE); return { ...r, fees, net: r.payments - r.refunds - fees, status: +new Date(r.week) < weekAgo ? "settled" : "pending" }; });
  res.json({ data, note: "Estimated: no payment gateway is connected. Fees use 2% (online) and 1.5% (COD remittance)." });
}));

/* GST summary by month and rate */
payments.get("/tax", can("payments:view"), ah(async (req, res) => {
  const lq = listQuery(req);
  const items = await prisma.orderItem.findMany({ where: { order: { status: { notIn: ["cancelled", "failed"] }, ...(lq.from || lq.to ? { placedAt: { ...(lq.from ? { gte: lq.from } : {}), ...(lq.to ? { lte: lq.to } : {}) } } : {}) } }, include: { order: { select: { placedAt: true, address: true } }, variant: { include: { product: { select: { taxRate: true } } } } } });
  const home = GST_STATES[String((await getSetting("general")).gstin ?? "").slice(0, 2)] ?? null; // the store's GSTIN state
  const map = new Map<string, any>();
  for (const i of items) {
    const rate = i.variant?.product.taxRate ?? 18; const month = i.order.placedAt.toISOString().slice(0, 7);
    const gross = i.price * i.qty; const taxable = Math.round(gross / (1 + rate / 100)); const tax = gross - taxable;
    const intra = sameState(JSON.parse(i.order.address).state, home); // same state → CGST + SGST, otherwise IGST
    const k = `${month}|${rate}`; const r = map.get(k) ?? { id: k, month, rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
    r.taxable += taxable; r.total += tax; if (intra) { r.cgst += Math.round(tax / 2); r.sgst += tax - Math.round(tax / 2); } else r.igst += tax;
    map.set(k, r);
  }
  res.json({ homeState: home, data: [...map.values()].sort((a, b) => b.month.localeCompare(a.month) || a.rate - b.rate) });
}));
