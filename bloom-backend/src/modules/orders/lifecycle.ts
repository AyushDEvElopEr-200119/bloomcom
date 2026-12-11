/* Order, refund and stock rules. Every status change goes through `transition`, which
   rejects illegal moves, applies side effects (stock, payments, shipments, invoices)
   and writes the order timeline + audit log in one database transaction. */
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { badRequest, HttpError, notFound } from "../../lib/http.js";
import { js, jp } from "../../lib/json.js";
import { ORDER_LABELS } from "../../lib/constants.js";
import { getSetting } from "../../lib/settings.js";

type Tx = Prisma.TransactionClient;
type Actor = { id?: number; name: string } | null;

export const NEXT: Record<string, string[]> = {
  placed: ["payment_verified", "confirmed", "cancelled", "failed"],
  payment_verified: ["confirmed", "cancelled"],
  confirmed: ["inventory_reserved", "cancelled"],
  inventory_reserved: ["picking", "cancelled"],
  picking: ["packing", "cancelled"],
  packing: ["ready_to_ship", "cancelled"],
  ready_to_ship: ["shipped", "cancelled"],
  shipped: ["in_transit"],
  in_transit: ["out_for_delivery"],
  out_for_delivery: ["delivered", "in_transit"], // back to in_transit = failed delivery attempt
  delivered: ["payment_reconciled"],
  payment_reconciled: [],
  cancelled: [], failed: [], returned: [],
};
export const RESERVED_STATES = ["inventory_reserved", "picking", "packing", "ready_to_ship"];
const SHIP_STATUS: Record<string, string> = { shipped: "picked_up", in_transit: "in_transit", out_for_delivery: "out_for_delivery", delivered: "delivered" };

export function allowedNext(order: { status: string; paymentMethod: string; paymentStatus: string }) {
  return (NEXT[order.status] ?? []).filter(s => {
    if (order.status === "placed" && s === "payment_verified") return order.paymentMethod !== "cod";
    if (order.status === "placed" && s === "confirmed") return order.paymentMethod === "cod";
    if (s === "failed") return order.paymentMethod !== "cod";
    if (s === "payment_reconciled") return ["paid"].includes(order.paymentStatus);
    return true;
  });
}

async function event(tx: Tx, orderId: number, status: string, note: string | undefined, actor: Actor) {
  await tx.orderEvent.create({ data: { orderId, status, note: note || ORDER_LABELS[status] || status, actor: actor?.name ?? "system" } });
}
async function audit(tx: Tx, actor: Actor, action: string, entityId: number, summary: string) {
  await tx.activityLog.create({ data: { staffId: actor?.id, staffName: actor?.name ?? "system", action, entity: "order", entityId: String(entityId), summary } });
}
const nextNo = async (tx: Tx, kind: "invoice" | "refund" | "credit") => {
  const y = new Date().getFullYear();
  if (kind === "invoice") return `INV-${y}-${String((await tx.invoice.count()) + 1).padStart(5, "0")}`;
  if (kind === "refund") return `RF${1001 + (await tx.refund.count())}`;
  return `CN-${y}-${String((await tx.creditNote.count()) + 1).padStart(4, "0")}`;
};

/* ---------- stock ---------- */
export async function reserveStock(tx: Tx, order: { id: number; number: string; items: { variantId: number | null; qty: number; name: string; options: string }[] }) {
  const warehouses = await tx.warehouse.findMany({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { id: "asc" }] });
  const lines = order.items.filter(i => i.variantId);
  for (const wh of warehouses) {
    const inv = await tx.inventoryItem.findMany({ where: { warehouseId: wh.id, variantId: { in: lines.map(l => l.variantId!) } } });
    const enough = lines.every(l => { const r = inv.find(x => x.variantId === l.variantId); return r && r.onHand - r.reserved >= l.qty; });
    if (!enough) continue;
    for (const l of lines) {
      await tx.inventoryItem.update({ where: { variantId_warehouseId: { variantId: l.variantId!, warehouseId: wh.id } }, data: { reserved: { increment: l.qty } } });
      await tx.stockMovement.create({ data: { variantId: l.variantId!, warehouseId: wh.id, qty: -l.qty, type: "reserve", ref: order.number } });
    }
    return wh;
  }
  const short = lines.map(l => l.name + (l.options ? ` (${l.options})` : "")).join(", ");
  throw new HttpError(409, `Not enough stock in any single warehouse for: ${short}. Receive stock or transfer it first.`);
}
async function moveStock(tx: Tx, order: { number: string; warehouseId: number | null; items: { variantId: number | null; qty: number }[] }, kind: "release" | "ship") {
  if (!order.warehouseId) return;
  for (const l of order.items) {
    if (!l.variantId) continue;
    await tx.inventoryItem.update({ where: { variantId_warehouseId: { variantId: l.variantId, warehouseId: order.warehouseId } }, data: kind === "release" ? { reserved: { decrement: l.qty } } : { reserved: { decrement: l.qty }, onHand: { decrement: l.qty } } });
    await tx.stockMovement.create({ data: { variantId: l.variantId, warehouseId: order.warehouseId, qty: kind === "release" ? l.qty : -l.qty, type: kind === "release" ? "release" : "sale", ref: order.number } });
  }
}
export async function restock(tx: Tx, warehouseId: number, variantId: number, qty: number, ref: string, reason = "Customer return") {
  await tx.inventoryItem.upsert({ where: { variantId_warehouseId: { variantId, warehouseId } }, create: { variantId, warehouseId, onHand: qty }, update: { onHand: { increment: qty } } });
  await tx.stockMovement.create({ data: { variantId, warehouseId, qty, type: "return", ref, reason } });
}

/* ---------- refunds ---------- */
export async function refundable(tx: Tx, orderId: number) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { refunds: true } });
  const taken = o.refunds.filter(r => r.status !== "failed").reduce((s, r) => s + r.amount, 0);
  const paid = ["paid", "reconciled", "partially_refunded"].includes(o.paymentStatus) ? o.total : 0;
  return { order: o, available: Math.max(0, paid - taken), taken };
}
export async function createRefund(tx: Tx, input: { orderId: number; amount: number; reason: string; method?: string; returnId?: number; complete?: boolean }, actor: Actor) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw badRequest("Refund amount must be a positive whole number of rupees");
  const { order, available } = await refundable(tx, input.orderId);
  if (available <= 0) throw badRequest("Nothing left to refund on this order (unpaid or already refunded)");
  if (input.amount > available) throw badRequest(`You can refund at most ₹${available.toLocaleString("en-IN")} on this order`);
  const refund = await tx.refund.create({ data: { number: await nextNo(tx, "refund"), orderId: order.id, returnId: input.returnId, amount: input.amount, reason: input.reason, method: input.method ?? "original", partial: input.amount < order.total, status: "pending" } });
  await event(tx, order.id, order.status, `Refund ${refund.number} of ₹${input.amount.toLocaleString("en-IN")} created (${input.reason})`, actor);
  await audit(tx, actor, "refund.create", order.id, `Created refund ${refund.number} for ${order.number}`);
  return input.complete ? completeRefund(tx, refund.id, actor) : refund;
}
export const REFUND_NEXT: Record<string, string[]> = { pending: ["processing", "completed", "failed"], processing: ["completed", "failed"], completed: [], failed: [] };
export async function setRefundStatus(tx: Tx, refundId: number, to: string, actor: Actor) {
  const r = await tx.refund.findUnique({ where: { id: refundId } }); if (!r) throw notFound("Refund");
  if (!REFUND_NEXT[r.status]?.includes(to)) throw badRequest(`A ${r.status} refund can't move to ${to}`);
  if (to === "completed") return completeRefund(tx, refundId, actor);
  const u = await tx.refund.update({ where: { id: refundId }, data: { status: to } });
  await audit(tx, actor, "refund.status", r.orderId, `Refund ${r.number} → ${to}`);
  return u;
}
async function completeRefund(tx: Tx, refundId: number, actor: Actor) {
  const r = await tx.refund.update({ where: { id: refundId }, data: { status: "completed" }, include: { order: true } });
  await tx.creditNote.create({ data: { number: await nextNo(tx, "credit"), refundId: r.id, amount: r.amount } });
  await tx.transaction.create({ data: { orderId: r.orderId, ref: `rfnd_${Date.now().toString(36)}${r.id}`, gateway: r.order.paymentMethod === "cod" ? "bank" : "simulated", method: r.method === "original" ? r.order.paymentMethod : r.method, type: "refund", amount: r.amount, status: "success", message: "Simulated refund (no gateway connected)" } });
  const done = (await tx.refund.findMany({ where: { orderId: r.orderId, status: "completed" } })).reduce((s, x) => s + x.amount, 0);
  await tx.order.update({ where: { id: r.orderId }, data: { paymentStatus: done >= r.order.total ? "refunded" : "partially_refunded" } });
  if (r.method === "points" && r.order.customerId) await tx.loyaltyEntry.create({ data: { customerId: r.order.customerId, points: r.amount, reason: "Refund as Bloom points", ref: r.number } });
  await event(tx, r.orderId, r.order.status, `Refund ${r.number} completed: ₹${r.amount.toLocaleString("en-IN")}`, actor);
  await audit(tx, actor, "refund.complete", r.orderId, `Completed refund ${r.number}`);
  return r;
}

/* ---------- order transitions ---------- */
export async function transition(orderId: number, to: string, actor: Actor, opts: { note?: string; courierId?: number; reason?: string } = {}) {
  return prisma.$transaction(async tx => {
    const o = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, shipments: true, invoice: true } });
    if (!o) throw notFound("Order");
    if (o.status === to) throw badRequest(`Order is already ${ORDER_LABELS[to] ?? to}`);
    const allowed = allowedNext(o);
    if (!allowed.includes(to)) throw new HttpError(409, `Can't move ${o.number} from "${ORDER_LABELS[o.status]}" to "${ORDER_LABELS[to] ?? to}". Next allowed: ${allowed.map(s => ORDER_LABELS[s]).join(", ") || "none"}.`);

    const data: Prisma.OrderUpdateInput = { status: to };
    switch (to) {
      case "payment_verified":
        data.paymentStatus = "paid";
        await tx.transaction.updateMany({ where: { orderId, type: "payment", status: "pending" }, data: { status: "success" } });
        break;
      case "confirmed":
        if (!o.invoice) await tx.invoice.create({ data: { number: await nextNo(tx, "invoice"), orderId, amount: o.total, tax: o.tax } });
        break;
      case "inventory_reserved": {
        const wh = await reserveStock(tx, o);
        data.warehouseId = wh.id;
        opts.note = opts.note || `Stock reserved at ${wh.code}`;
        break;
      }
      case "picking": break;
      case "packing": for (const i of o.items) await tx.orderItem.update({ where: { id: i.id }, data: { picked: i.qty } }); break;
      case "ready_to_ship": {
        for (const i of o.items) await tx.orderItem.update({ where: { id: i.id }, data: { packed: i.qty } });
        if (!o.shipments.some(s => s.type === "forward")) {
          const courier = opts.courierId ? await tx.courier.findUnique({ where: { id: opts.courierId } }) : await tx.courier.findFirst({ where: { active: true }, orderBy: { priority: "asc" } });
          if (!courier) throw badRequest("Add an active courier in Shipping › Couriers first");
          const awb = `${courier.code}${Date.now().toString().slice(-8)}`;
          await tx.shipment.create({ data: { orderId, courierId: courier.id, awb, weightGrams: 400 * o.items.length + 200, events: js([{ at: new Date(), status: "created", note: "Label created", location: "Warehouse" }]) } });
          opts.note = opts.note || `Label ${awb} created with ${courier.name}`;
        }
        break;
      }
      case "shipped": await moveStock(tx, o, "ship"); break;
      case "delivered":
        if (o.paymentMethod === "cod") {
          data.paymentStatus = "paid";
          await tx.transaction.create({ data: { orderId, ref: `cod_${Date.now().toString(36)}${orderId}`, gateway: "cod", method: "cod", amount: o.total, status: "success", message: "Cash collected by courier" } });
        }
        if (o.customerId) {
          const s = await getSetting("checkout");
          if (s.pointsEnabled) await tx.loyaltyEntry.create({ data: { customerId: o.customerId, points: Math.floor(o.total / 100) * s.pointsPer100, reason: "Order delivered", ref: o.number } });
        }
        break;
      case "payment_reconciled": data.paymentStatus = "reconciled"; break;
      case "failed": data.paymentStatus = "failed"; if (o.pointsUsed && o.customerId) await tx.loyaltyEntry.create({ data: { customerId: o.customerId, points: o.pointsUsed, reason: "Points returned (payment failed)", ref: o.number } }); await tx.transaction.updateMany({ where: { orderId, type: "payment", status: "pending" }, data: { status: "failed" } }); break;
      case "cancelled":
        if (RESERVED_STATES.includes(o.status)) await moveStock(tx, o, "release");
        data.cancelReason = opts.reason || opts.note || "Cancelled by store";
        if (o.pointsUsed && o.customerId) await tx.loyaltyEntry.create({ data: { customerId: o.customerId, points: o.pointsUsed, reason: "Points returned (order cancelled)", ref: o.number } });
        for (const s of o.shipments) await tx.shipment.update({ where: { id: s.id }, data: { status: "failed", exception: "Order cancelled before pickup" } });
        break;
    }
    // keep the forward shipment in step with the order
    if (SHIP_STATUS[to] || (o.status === "out_for_delivery" && to === "in_transit")) {
      const s = o.shipments.find(x => x.type === "forward");
      if (s) {
        const failedAttempt = o.status === "out_for_delivery" && to === "in_transit";
        const evs = jp<object[]>(s.events, []);
        evs.push({ at: new Date(), status: failedAttempt ? "exception" : SHIP_STATUS[to], note: failedAttempt ? "Delivery attempt failed" : ORDER_LABELS[to], location: "" });
        await tx.shipment.update({ where: { id: s.id }, data: { status: failedAttempt ? "in_transit" : SHIP_STATUS[to], attempts: failedAttempt ? { increment: 1 } : undefined, exception: failedAttempt ? "Customer not available" : null, events: js(evs) } });
      }
    }
    const updated = await tx.order.update({ where: { id: orderId }, data });
    await event(tx, orderId, to, opts.note, actor);
    await audit(tx, actor, "order.status", orderId, `${o.number}: ${ORDER_LABELS[o.status]} → ${ORDER_LABELS[to]}`);

    // prepaid cancellations get a pending refund for finance to process
    if (to === "cancelled" && ["paid", "partially_refunded"].includes(o.paymentStatus)) {
      const { available } = await refundable(tx, orderId);
      if (available > 0) await createRefund(tx, { orderId, amount: available, reason: "Order cancelled" }, actor);
    }
    return updated;
  });
}
