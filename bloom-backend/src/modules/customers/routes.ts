import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { crud } from "../../lib/crud.js";
import { toCsv, sendCsv } from "../../lib/csv.js";
import { can } from "../../middleware/auth.js";

const PAID = ["paid", "reconciled", "partially_refunded"];

/* ================= customers ================= */
export const customers = Router();

async function withStats(rows: { id: number }[]) {
  const ids = rows.map(r => r.id);
  const [orders, points] = await Promise.all([
    prisma.order.groupBy({ by: ["customerId"], where: { customerId: { in: ids }, paymentStatus: { in: PAID } }, _sum: { total: true }, _count: true, _max: { placedAt: true } }),
    prisma.loyaltyEntry.groupBy({ by: ["customerId"], where: { customerId: { in: ids } }, _sum: { points: true } }),
  ]);
  return (c: any) => { const o = orders.find(x => x.customerId === c.id); return { ...c, orders: o?._count ?? 0, spent: o?._sum.total ?? 0, lastOrderAt: o?._max.placedAt ?? null, points: points.find(p => p.customerId === c.id)?._sum.points ?? 0 }; };
}
function customerWhere(req: import("express").Request) {
  const lq = listQuery(req, ["name", "createdAt", "lastSeen"], "createdAt"); const where: any = {};
  if (lq.q) where.OR = [{ name: { contains: lq.q } }, { email: { contains: lq.q } }, { phone: { contains: lq.q } }];
  if (req.query.groupId) where.groupId = Number(req.query.groupId);
  if (lq.status === "blocked") where.blocked = true; else if (lq.status === "active") where.blocked = false;
  if (req.query.marketing) where.marketing = req.query.marketing === "true";
  if (lq.from || lq.to) where.createdAt = { ...(lq.from ? { gte: lq.from } : {}), ...(lq.to ? { lte: lq.to } : {}) };
  return { lq, where };
}
customers.get("/", can("customers:view"), ah(async (req, res) => {
  const { lq, where } = customerWhere(req);
  const [rows, total] = await Promise.all([prisma.customer.findMany({ where, include: { group: true }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.customer.count({ where })]);
  const add = await withStats(rows);
  res.json(paged(rows.map(add), total, lq));
}));
customers.get("/export", can("customers:view"), ah(async (req, res) => {
  const { where } = customerWhere(req);
  const rows = await prisma.customer.findMany({ where, include: { group: true }, take: 10000 }); const add = await withStats(rows);
  sendCsv(res, "bloom-customers.csv", toCsv(rows.map(add).map(c => ({ name: c.name, email: c.email, phone: c.phone, group: c.group?.name, orders: c.orders, spent: c.spent, points: c.points, marketing: c.marketing, blocked: c.blocked, joined: c.createdAt }))));
}));
customers.get("/:id", can("customers:view"), ah(async (req, res) => {
  const c = await prisma.customer.findUnique({ where: { id: idParam(req) }, include: { group: true, addresses: true, orders: { orderBy: { placedAt: "desc" }, take: 50, include: { _count: { select: { items: true } } } }, reviews: { include: { product: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 20 }, tickets: { orderBy: { createdAt: "desc" }, take: 20 }, points: { orderBy: { createdAt: "desc" }, take: 30 } } });
  if (!c) throw notFound("Customer");
  const add = await withStats([c]);
  const returnsCount = await prisma.returnRequest.count({ where: { order: { customerId: c.id } } });
  const activity = [
    ...c.orders.map(o => ({ at: o.placedAt, text: `Placed order ${o.number} (₹${o.total.toLocaleString("en-IN")})`, href: `/orders/${o.id}` })),
    ...c.reviews.map(r => ({ at: r.createdAt, text: `Reviewed ${r.product.name} (${r.rating}★)` })),
    ...c.tickets.map(t => ({ at: t.createdAt, text: `Opened ticket ${t.number}: ${t.subject}`, href: `/support/tickets/${t.id}` })),
  ].sort((a, b) => +b.at - +a.at).slice(0, 30);
  res.json({ ...add(c), returnsCount, aov: add(c).orders ? Math.round(add(c).spent / add(c).orders) : 0, activity });
}));
const customerIn = z.object({ name: z.string().trim().min(2), email: z.string().email(), phone: z.string().regex(/^\d{10}$/, "10-digit phone").optional().nullable().or(z.literal("")), groupId: z.number().int().nullable().optional(), marketing: z.boolean().default(true), notes: z.string().max(2000).optional().nullable() });
customers.post("/", can("customers:manage"), ah(async (req, res) => {
  const d = parse(customerIn, req.body);
  const c = await prisma.customer.create({ data: { ...d, email: d.email.toLowerCase(), phone: d.phone || null } });
  await logActivity(req, "customer.create", "customer", c.id, `Added customer ${c.name}`); res.status(201).json(c);
}));
customers.patch("/:id", can("customers:manage"), ah(async (req, res) => {
  const id = idParam(req); const d = parse(customerIn.partial().extend({ blocked: z.boolean().optional(), blockNote: z.string().max(300).optional().nullable() }), req.body);
  if (d.blocked && !d.blockNote) throw badRequest("Add a note explaining why this customer is blocked", [{ path: "blockNote", message: "Required when blocking" }]);
  const c = await prisma.customer.update({ where: { id }, data: { ...d, email: d.email?.toLowerCase(), phone: d.phone === "" ? null : d.phone } });
  await logActivity(req, d.blocked !== undefined ? (d.blocked ? "customer.block" : "customer.unblock") : "customer.update", "customer", id, `${d.blocked ? "Blocked" : d.blocked === false ? "Unblocked" : "Updated"} customer ${c.name}`);
  res.json(c);
}));
customers.post("/:id/points", can("customers:manage"), ah(async (req, res) => {
  const d = parse(z.object({ points: z.number().int().refine(n => n !== 0, "Enter a non-zero amount"), reason: z.string().trim().min(3) }), req.body);
  if (!(await prisma.customer.findUnique({ where: { id: idParam(req) }, select: { id: true } }))) throw notFound("Customer");
  if (d.points < 0) {
    const balance = (await prisma.loyaltyEntry.aggregate({ where: { customerId: idParam(req) }, _sum: { points: true } }))._sum.points ?? 0;
    if (-d.points > balance) throw badRequest(`This customer only has ${balance} points`, [{ path: "points", message: `At most ${balance}` }]);
  }
  const e = await prisma.loyaltyEntry.create({ data: { customerId: idParam(req), points: d.points, reason: d.reason } });
  await logActivity(req, "customer.points", "customer", idParam(req), `${d.points > 0 ? "Added" : "Removed"} ${Math.abs(d.points)} points: ${d.reason}`); res.status(201).json(e);
}));
customers.post("/:id/addresses", can("customers:manage"), ah(async (req, res) => {
  const d = parse(z.object({ label: z.string().default("Home"), name: z.string().min(2), phone: z.string().regex(/^\d{10}$/), line: z.string().min(5), city: z.string().min(2), state: z.string().min(2), pin: z.string().regex(/^\d{6}$/), isDefault: z.boolean().default(false) }), req.body);
  const id = idParam(req);
  if (d.isDefault) await prisma.address.updateMany({ where: { customerId: id }, data: { isDefault: false } });
  res.status(201).json(await prisma.address.create({ data: { ...d, customerId: id } }));
}));

/* ================= groups & segments ================= */
export const groups = crud({
  model: "customerGroup", module: "customers", entity: "customer group", search: ["name"], sortable: ["name"], defaultSort: "name",
  schema: z.object({ name: z.string().trim().min(2), discount: z.number().int().min(0).max(90).default(0), rules: z.record(z.string(), z.any()).default({}) }),
  include: { _count: { select: { customers: true } } }, toDb: d => ({ ...d, rules: d.rules ? js(d.rules) : undefined }), fromDb: g => ({ ...g, rules: jp(g.rules, {}), customerCount: g._count?.customers }),
  canDelete: async g => ((await prisma.customer.count({ where: { groupId: g.id } })) ? "Group has customers: move them first" : null),
});

/* Segments are computed live from order history. */
export const segments = Router();
segments.get("/", can("customers:view"), ah(async (_req, res) => {
  const now = Date.now(), d = 864e5;
  const all = await prisma.customer.findMany({ select: { id: true, createdAt: true, marketing: true, blocked: true } });
  const stats = await prisma.order.groupBy({ by: ["customerId"], where: { paymentStatus: { in: PAID } }, _sum: { total: true }, _count: true, _max: { placedAt: true } });
  const s = (id: number) => stats.find(x => x.customerId === id);
  const defs = [
    ["champions", "Champions", "Spent ₹30,000+ and ordered in the last 30 days", (c: any) => (s(c.id)?._sum.total ?? 0) >= 30000 && +(s(c.id)?._max.placedAt ?? 0) > now - 30 * d],
    ["loyal", "Loyal", "3 or more paid orders", (c: any) => (s(c.id)?._count ?? 0) >= 3],
    ["new", "New customers", "Joined in the last 60 days", (c: any) => +c.createdAt > now - 60 * d],
    ["at-risk", "At risk", "Ordered before, but not in the last 45 days", (c: any) => !!s(c.id) && +(s(c.id)!._max.placedAt ?? 0) < now - 45 * d],
    ["never", "Never ordered", "Signed up but have no paid orders", (c: any) => !s(c.id)],
    ["subscribed", "Marketing subscribers", "Opted in to marketing", (c: any) => c.marketing && !c.blocked],
  ] as const;
  res.json({ data: defs.map(([key, name, rule, fn]) => { const members = all.filter(fn); return { key, name, rule, count: members.length, value: members.reduce((a, c) => a + (s(c.id)?._sum.total ?? 0), 0), customerIds: members.slice(0, 200).map(m => m.id) }; }) });
}));

/* ================= support tickets ================= */
export const tickets = Router();
tickets.get("/", can("support:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "updatedAt", "priority"], "updatedAt"); const where: any = {};
  if (lq.q) where.OR = [{ number: { contains: lq.q } }, { subject: { contains: lq.q } }, { name: { contains: lq.q } }, { email: { contains: lq.q } }, { orderNumber: { contains: lq.q } }];
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.kind) where.kind = String(req.query.kind);
  if (req.query.priority) where.priority = String(req.query.priority);
  if (req.query.assignee) where.assignee = req.query.assignee === "none" ? null : String(req.query.assignee);
  if (req.query.customerId) where.customerId = Number(req.query.customerId);
  const [rows, total, counts] = await Promise.all([prisma.ticket.findMany({ where, include: { _count: { select: { messages: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.ticket.count({ where }), prisma.ticket.groupBy({ by: ["status"], _count: true })]);
  res.json({ ...paged(rows, total, lq), counts: Object.fromEntries(counts.map(c => [c.status, c._count])) });
}));
tickets.get("/:id", can("support:view"), ah(async (req, res) => {
  const t = await prisma.ticket.findUnique({ where: { id: idParam(req) }, include: { messages: { orderBy: { createdAt: "asc" } }, customer: true } }); if (!t) throw notFound("Ticket");
  const order = t.orderNumber ? await prisma.order.findUnique({ where: { number: t.orderNumber }, select: { id: true, number: true, status: true, total: true } }) : null;
  res.json({ ...t, order });
}));
tickets.post("/", can("support:manage"), ah(async (req, res) => {
  const d = parse(z.object({ customerId: z.number().int().optional(), name: z.string().min(2), email: z.string().email(), kind: z.enum(["query", "complaint", "request"]).default("query"), topic: z.string().min(2), subject: z.string().min(3), orderNumber: z.string().optional(), priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"), message: z.string().min(3) }), req.body);
  const t = await prisma.ticket.create({ data: { number: `TK${5001 + (await prisma.ticket.count())}`, customerId: d.customerId, name: d.name, email: d.email, kind: d.kind, topic: d.topic, subject: d.subject, orderNumber: d.orderNumber, priority: d.priority, assignee: req.staff!.name, messages: { create: [{ from: "customer", author: d.name, body: d.message }] } } });
  await logActivity(req, "ticket.create", "ticket", t.id, `Logged ticket ${t.number}`); res.status(201).json(t);
}));
tickets.patch("/:id", can("support:manage"), ah(async (req, res) => {
  const d = parse(z.object({ status: z.enum(["open", "pending", "on_hold", "resolved", "closed"]).optional(), priority: z.enum(["low", "normal", "high", "urgent"]).optional(), assignee: z.string().nullable().optional(), kind: z.enum(["query", "complaint", "request"]).optional() }), req.body);
  const t = await prisma.ticket.update({ where: { id: idParam(req) }, data: d });
  await logActivity(req, "ticket.update", "ticket", t.id, `${t.number}: ${Object.entries(d).map(([k, v]) => `${k} → ${v}`).join(", ")}`); res.json(t);
}));
/* reply to the customer (email is simulated: nothing is sent) or add an internal note */
tickets.post("/:id/messages", can("support:manage"), ah(async (req, res) => {
  const d = parse(z.object({ body: z.string().trim().min(2, "Write a reply"), internal: z.boolean().default(false), status: z.enum(["open", "pending", "resolved", "closed"]).optional() }), req.body);
  const id = idParam(req);
  const m = await prisma.ticketMessage.create({ data: { ticketId: id, from: "staff", author: req.staff!.name, body: d.body, internal: d.internal } });
  await prisma.ticket.update({ where: { id }, data: { status: d.status ?? (d.internal ? undefined : "pending"), assignee: undefined } });
  await logActivity(req, "ticket.reply", "ticket", id, d.internal ? "Added internal note" : "Replied to customer (email simulated)");
  res.status(201).json({ ...m, delivery: d.internal ? null : "simulated" });
}));
