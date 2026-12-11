import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, HttpError, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { RETURN_FLOW } from "../../lib/constants.js";
import { can } from "../../middleware/auth.js";
import { createRefund, REFUND_NEXT, restock, setRefundStatus } from "../orders/lifecycle.js";

/* Returns & exchanges (/returns) and refunds (/refunds). */
export const returns = Router();
export const refunds = Router();
const actor = (req: import("express").Request) => ({ id: req.staff!.id, name: req.staff!.name });

const withOrder = { order: { include: { customer: true, items: true } } } as const;
const shape = (x: any) => ({ ...x, items: jp<{ orderItemId: number; qty: number; swap?: string }[]>(x.items, []).map(l => ({ ...l, item: x.order?.items?.find((i: any) => i.id === l.orderItemId) })) });

returns.get("/", can("returns:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "amount", "number"], "createdAt");
  const where: any = {};
  if (lq.q) where.OR = [{ number: { contains: lq.q } }, { order: { number: { contains: lq.q } } }, { order: { customer: { name: { contains: lq.q } } } }];
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.type) where.type = String(req.query.type);
  const [rows, total] = await Promise.all([prisma.returnRequest.findMany({ where, include: withOrder, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.returnRequest.count({ where })]);
  res.json(paged(rows.map(shape), total, lq));
}));

returns.get("/analytics", can("returns:view"), ah(async (_req, res) => {
  const [byReason, byStatus, byType, orders, all] = await Promise.all([
    prisma.returnRequest.groupBy({ by: ["reason"], _count: true }),
    prisma.returnRequest.groupBy({ by: ["status"], _count: true }),
    prisma.returnRequest.groupBy({ by: ["type"], _count: true }),
    prisma.order.count({ where: { status: { in: ["delivered", "payment_reconciled", "returned"] } } }),
    prisma.returnRequest.findMany({ select: { amount: true } }),
  ]);
  res.json({ returnRate: orders ? +((all.length / orders) * 100).toFixed(1) : 0, value: all.reduce((s, r) => s + r.amount, 0), byReason: byReason.map(x => ({ name: x.reason, value: x._count })), byStatus: byStatus.map(x => ({ name: x.status, value: x._count })), byType: byType.map(x => ({ name: x.type, value: x._count })) });
}));

returns.get("/:id", can("returns:view"), ah(async (req, res) => {
  const x = await prisma.returnRequest.findUnique({ where: { id: idParam(req) }, include: withOrder });
  if (!x) throw notFound("Return");
  const refundsFor = await prisma.refund.findMany({ where: { returnId: x.id } });
  const shipment = await prisma.shipment.findFirst({ where: { orderId: x.orderId, type: "return" }, include: { courier: true } });
  res.json({ ...shape(x), next: RETURN_FLOW[x.status] ?? [], refunds: refundsFor, shipment: shipment ? { ...shipment, events: jp(shipment.events, []) } : null });
}));

returns.post("/:id/status", can("returns:manage"), ah(async (req, res) => {
  const { status, note } = parse(z.object({ status: z.string(), note: z.string().max(500).optional() }), req.body);
  const id = idParam(req); const a = actor(req);
  const out = await prisma.$transaction(async tx => {
    const x = await tx.returnRequest.findUnique({ where: { id }, include: { order: { include: { items: true } } } });
    if (!x) throw notFound("Return");
    const next = RETURN_FLOW[x.status] ?? [];
    if (!next.includes(status)) throw new HttpError(409, `A return that is "${x.status}" can only move to: ${next.join(", ") || "nothing (it's finished)"}`);
    if (status === "refunded" && x.type !== "return") throw badRequest("Exchanges ship a replacement instead of refunding");
    if (status === "replacement_shipped" && x.type !== "exchange") throw badRequest("Only exchanges ship a replacement");
    const lines = jp<{ orderItemId: number; qty: number }[]>(x.items, []);
    const data: any = { status };
    if (["approved", "rejected"].includes(status)) data.decisionNote = note ?? null;
    if (status === "pickup_scheduled") {
      const courier = await tx.courier.findFirst({ where: { active: true }, orderBy: { priority: "asc" } });
      if (courier) await tx.shipment.create({ data: { orderId: x.orderId, courierId: courier.id, type: "return", awb: `R${courier.code}${Date.now().toString().slice(-8)}`, status: "pickup_scheduled", pickupAt: new Date(Date.now() + 864e5), events: js([{ at: new Date(), status: "pickup_scheduled", note: "Reverse pickup booked" }]) } });
    }
    if (status === "picked_up" || status === "received") await tx.shipment.updateMany({ where: { orderId: x.orderId, type: "return" }, data: { status: status === "picked_up" ? "picked_up" : "delivered" } });
    if (status === "qc_passed" && !x.restocked) {
      const wh = x.order.warehouseId ?? (await tx.warehouse.findFirst({ where: { isDefault: true } }))?.id;
      for (const l of lines) {
        const it = x.order.items.find(i => i.id === l.orderItemId); if (!it) continue;
        await tx.orderItem.update({ where: { id: it.id }, data: { returned: { increment: l.qty } } });
        if (it.variantId && wh) await restock(tx, wh, it.variantId, l.qty, x.number);
      }
      data.restocked = true;
    }
    if (status === "refunded") {
      await createRefund(tx, { orderId: x.orderId, amount: x.amount, reason: `Return ${x.number}: ${x.reason}`, method: x.refundTo, returnId: x.id, complete: true }, a);
      const items = await tx.orderItem.findMany({ where: { orderId: x.orderId } });
      if (items.every(i => i.returned >= i.qty)) {
        await tx.order.update({ where: { id: x.orderId }, data: { status: "returned" } });
        await tx.orderEvent.create({ data: { orderId: x.orderId, status: "returned", note: `All items returned (${x.number})`, actor: a.name } });
      }
    }
    if (status === "replacement_shipped") await tx.orderEvent.create({ data: { orderId: x.orderId, status: x.order.status, note: `Replacement shipped for exchange ${x.number}`, actor: a.name } });
    const u = await tx.returnRequest.update({ where: { id }, data });
    await tx.orderEvent.create({ data: { orderId: x.orderId, status: x.order.status, note: `Return ${x.number}: ${status.replace(/_/g, " ")}${note ? ` (${note})` : ""}`, actor: a.name } });
    await tx.activityLog.create({ data: { staffId: a.id, staffName: a.name, action: "return.status", entity: "return", entityId: String(id), summary: `${x.number} → ${status}` } });
    return u;
  });
  res.json(out);
}));

/* staff can raise a return on a customer's behalf (e.g. from a phone call) */
returns.post("/", can("returns:manage"), ah(async (req, res) => {
  const d = parse(z.object({ orderId: z.number().int(), type: z.enum(["return", "exchange"]), reason: z.string().min(3), note: z.string().optional(), items: z.array(z.object({ orderItemId: z.number().int(), qty: z.number().int().positive(), swap: z.string().optional() })).min(1) }), req.body);
  const o = await prisma.order.findUnique({ where: { id: d.orderId }, include: { items: true } }); if (!o) throw notFound("Order");
  if (!["delivered", "payment_reconciled"].includes(o.status)) throw badRequest("Only delivered orders can be returned");
  let amount = 0;
  for (const l of d.items) { const it = o.items.find(i => i.id === l.orderItemId); if (!it) throw badRequest("Item not in this order"); if (l.qty > it.qty - it.returned) throw badRequest(`Only ${it.qty - it.returned} of ${it.name} can be returned`); amount += it.price * l.qty; }
  // same rule as customer returns: items carry their share of the order discount, and exchanges refund nothing
  amount = d.type === "return" ? Math.max(0, Math.min(o.total, amount - Math.round(o.subtotal ? o.discount * amount / o.subtotal : 0))) : 0;
  const number = `RT${1001 + (await prisma.returnRequest.count())}`;
  const x = await prisma.returnRequest.create({ data: { number, orderId: o.id, type: d.type, reason: d.reason, note: d.note, items: js(d.items), amount } });
  await prisma.orderEvent.create({ data: { orderId: o.id, status: o.status, note: `${d.type === "exchange" ? "Exchange" : "Return"} ${number} requested by staff`, actor: req.staff!.name } });
  res.status(201).json(x);
}));

/* ---------- refunds ---------- */
refunds.get("/", can("payments:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "amount"], "createdAt");
  const where: any = {};
  if (lq.q) where.OR = [{ number: { contains: lq.q } }, { order: { number: { contains: lq.q } } }, { reason: { contains: lq.q } }];
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.partial) where.partial = req.query.partial === "true";
  const [rows, total] = await Promise.all([prisma.refund.findMany({ where, include: { order: { include: { customer: true } }, creditNote: true }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.refund.count({ where })]);
  res.json(paged(rows.map(x => ({ ...x, next: REFUND_NEXT[x.status] })), total, lq));
}));
refunds.post("/:id/status", can("payments:manage"), ah(async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(["processing", "completed", "failed"]) }), req.body);
  res.json(await prisma.$transaction(tx => setRefundStatus(tx, idParam(req), status, actor(req))));
}));
