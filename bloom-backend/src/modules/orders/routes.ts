import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { toCsv, sendCsv } from "../../lib/csv.js";
import { GST_STATES, ORDER_FLOW, ORDER_LABELS, sameState } from "../../lib/constants.js";
import { getSetting } from "../../lib/settings.js";
import { can } from "../../middleware/auth.js";
import { allowedNext, createRefund, refundable, transition } from "./lifecycle.js";

const r = Router();
const actor = (req: import("express").Request) => ({ id: req.staff!.id, name: req.staff!.name });

function orderWhere(req: import("express").Request) {
  const lq = listQuery(req, ["placedAt", "total", "number", "status"], "placedAt");
  const where: any = {};
  if (lq.q) where.OR = [{ number: { contains: lq.q } }, { customer: { name: { contains: lq.q } } }, { customer: { email: { contains: lq.q } } }, { items: { some: { sku: { contains: lq.q } } } }];
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.paymentStatus) where.paymentStatus = { in: String(req.query.paymentStatus).split(",") };
  if (req.query.paymentMethod) where.paymentMethod = { in: String(req.query.paymentMethod).split(",") };
  if (req.query.customerId) where.customerId = Number(req.query.customerId);
  if (lq.from || lq.to) where.placedAt = { ...(lq.from ? { gte: lq.from } : {}), ...(lq.to ? { lte: lq.to } : {}) };
  return { lq, where };
}
const listRow = (o: any) => ({ id: o.id, number: o.number, status: o.status, paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod, total: o.total, items: o._count?.items ?? o.items?.length, customer: o.customer ? { id: o.customer.id, name: o.customer.name, email: o.customer.email } : null, city: jp<{ city?: string }>(o.address, {}).city, placedAt: o.placedAt, channel: o.channel });

r.get("/", can("orders:view"), ah(async (req, res) => {
  const { lq, where } = orderWhere(req);
  const [rows, total] = await Promise.all([
    prisma.order.findMany({ where, include: { customer: true, _count: { select: { items: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }),
    prisma.order.count({ where }),
  ]);
  res.json(paged(rows.map(listRow), total, lq));
}));

/* counts per status for tabs and the fulfilment board */
r.get("/summary", can("orders:view"), ah(async (_req, res) => {
  const g = await prisma.order.groupBy({ by: ["status"], _count: true });
  const counts = Object.fromEntries(g.map(x => [x.status, x._count]));
  res.json({ counts, flow: ORDER_FLOW.map(s => ({ key: s, label: ORDER_LABELS[s], count: counts[s] ?? 0 })), labels: ORDER_LABELS });
}));

/* fulfilment board: open orders grouped by stage, with their lines (for picking/packing) */
r.get("/board", can("orders:view"), ah(async (req, res) => {
  const stages = String(req.query.stages || "confirmed,inventory_reserved,picking,packing,ready_to_ship").split(",");
  const rows = await prisma.order.findMany({ where: { status: { in: stages } }, include: { customer: true, items: true, shipments: { include: { courier: true } } }, orderBy: { placedAt: "asc" }, take: 300 });
  res.json({ stages: stages.map(s => ({ key: s, label: ORDER_LABELS[s], orders: rows.filter(o => o.status === s).map(o => ({ ...listRow(o), deliveryOption: o.deliveryOption, warehouseId: o.warehouseId, lines: o.items, shipment: o.shipments[0] ?? null })) })) });
}));

r.get("/export", can("orders:view"), ah(async (req, res) => {
  const { where } = orderWhere(req);
  const rows = await prisma.order.findMany({ where, include: { customer: true, items: true }, orderBy: { placedAt: "desc" }, take: 5000 });
  sendCsv(res, "bloom-orders.csv", toCsv(rows.map(o => ({ number: o.number, placedAt: o.placedAt, status: ORDER_LABELS[o.status], payment: o.paymentMethod, paymentStatus: o.paymentStatus, customer: o.customer?.name, email: o.customer?.email, items: o.items.map(i => `${i.qty}x ${i.sku}`).join(" | "), subtotal: o.subtotal, discount: o.discount, shipping: o.shippingFee + o.codFee, tax: o.tax, total: o.total, coupon: o.couponCode }))));
}));

r.get("/:id", can("orders:view"), ah(async (req, res) => {
  const o = await prisma.order.findUnique({ where: { id: idParam(req) }, include: { customer: { include: { _count: { select: { orders: true } } } }, items: { include: { variant: { include: { product: { select: { id: true, name: true } } } } } }, events: { orderBy: { createdAt: "asc" } }, notes: { orderBy: { createdAt: "desc" } }, shipments: { include: { courier: true } }, transactions: { orderBy: { createdAt: "asc" } }, refunds: { include: { creditNote: true } }, returns: true, invoice: true } });
  if (!o) throw notFound("Order");
  const warehouse = o.warehouseId ? await prisma.warehouse.findUnique({ where: { id: o.warehouseId } }) : null;
  const { available } = await refundable(prisma as any, o.id);
  const home = GST_STATES[String((await getSetting("general")).gstin ?? "").slice(0, 2)] ?? null;
  const address = jp<{ state?: string }>(o.address, {});
  res.json({ ...o, address, gstHomeState: home, intraState: sameState(address.state, home) /* CGST + SGST when the buyer is in the store's GSTIN state */, tags: jp(o.tags, []), shipments: o.shipments.map(s => ({ ...s, events: jp(s.events, []) })), returns: o.returns.map(x => ({ ...x, items: jp(x.items, []) })), warehouse, next: allowedNext(o), refundable: available, labels: ORDER_LABELS });
}));

r.post("/:id/status", can("orders:manage"), ah(async (req, res) => {
  const { status, note, courierId, reason } = parse(z.object({ status: z.string(), note: z.string().max(500).optional(), courierId: z.number().int().optional(), reason: z.string().max(200).optional() }), req.body);
  res.json(await transition(idParam(req), status, actor(req), { note, courierId, reason }));
}));

/* move many orders one step (e.g. mark 20 orders as Picking). Reports per-order failures. */
r.post("/bulk-status", can("orders:manage"), ah(async (req, res) => {
  const { ids, status } = parse(z.object({ ids: z.array(z.number().int()).min(1).max(200), status: z.string() }), req.body);
  const done: number[] = []; const failed: { id: number; error: string }[] = [];
  for (const id of ids) { try { await transition(id, status, actor(req)); done.push(id); } catch (e: any) { failed.push({ id, error: e.message }); } }
  res.json({ done: done.length, failed });
}));

r.post("/:id/notes", can("orders:manage"), ah(async (req, res) => {
  const { body, internal } = parse(z.object({ body: z.string().trim().min(1).max(2000), internal: z.boolean().default(true) }), req.body);
  const n = await prisma.orderNote.create({ data: { orderId: idParam(req), body, internal, author: req.staff!.name } });
  res.status(201).json(n);
}));

r.patch("/:id", can("orders:manage"), ah(async (req, res) => {
  const id = idParam(req);
  const d = parse(z.object({ tags: z.array(z.string()).optional(), address: z.object({ name: z.string().min(2), phone: z.string().regex(/^\d{10}$/, "10-digit phone"), line: z.string().min(5), city: z.string().min(2), state: z.string().min(2), pin: z.string().regex(/^\d{6}$/, "6-digit PIN") }).optional() }), req.body);
  const o = await prisma.order.findUnique({ where: { id } }); if (!o) throw notFound("Order");
  if (d.address && ORDER_FLOW.indexOf(o.status as any) >= ORDER_FLOW.indexOf("shipped")) throw badRequest("The address can't change after the order has shipped");
  const u = await prisma.order.update({ where: { id }, data: { tags: d.tags ? JSON.stringify(d.tags) : undefined, address: d.address ? JSON.stringify(d.address) : undefined } });
  if (d.address) await prisma.orderEvent.create({ data: { orderId: id, status: o.status, note: "Delivery address updated", actor: req.staff!.name } });
  await logActivity(req, "order.update", "order", id, `Updated ${o.number}`);
  res.json(u);
}));

r.post("/:id/refunds", can("payments:manage"), ah(async (req, res) => {
  const d = parse(z.object({ amount: z.number().int().positive(), reason: z.string().trim().min(3), method: z.enum(["original", "bank", "points"]).default("original"), complete: z.boolean().default(false) }), req.body);
  res.status(201).json(await prisma.$transaction(tx => createRefund(tx, { orderId: idParam(req), ...d }, actor(req))));
}));

export default r;
