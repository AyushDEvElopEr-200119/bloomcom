import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { crud } from "../../lib/crud.js";
import { can } from "../../middleware/auth.js";
import { transition } from "../orders/lifecycle.js";

export const zones = crud({
  model: "shippingZone", module: "shipping", entity: "shipping zone", search: ["name"], sortable: ["name", "id"], defaultSort: "id",
  schema: z.object({ name: z.string().trim().min(2), regions: z.array(z.string()).min(1, "Add at least one state (or * for everywhere)"), active: z.boolean().default(true) }),
  include: { methods: true }, toDb: d => ({ ...d, regions: d.regions ? js(d.regions) : undefined }), fromDb: z => ({ ...z, regions: jp(z.regions, []) }),
});

export const methods = crud({
  model: "shippingMethod", module: "shipping", entity: "shipping method", search: ["name"], sortable: ["rate", "id"], defaultSort: "id",
  filters: req => (req.query.zoneId ? { zoneId: Number(req.query.zoneId) } : {}),
  schema: z.object({ zoneId: z.number().int(), name: z.string().trim().min(2), minDays: z.number().int().min(0), maxDays: z.number().int().min(0), rate: z.number().int().min(0), freeAbove: z.number().int().min(0).nullable().optional(), codAllowed: z.boolean().default(true), active: z.boolean().default(true) }),
  toDb: d => { if (d.minDays != null && d.maxDays != null && d.maxDays < d.minDays) throw badRequest("Max days must be at least min days", [{ path: "maxDays", message: "Must be ≥ min days" }]); return d; },
  include: { zone: { select: { name: true } } },
});

export const couriers = crud({
  model: "courier", module: "shipping", entity: "courier", search: ["name", "code"], sortable: ["priority", "name"], defaultSort: "priority",
  schema: z.object({ name: z.string().trim().min(2), code: z.string().trim().min(2).max(5).regex(/^[A-Z]+$/, "Capital letters only"), tracking: z.string().includes("{awb}", { message: "Include {awb} where the tracking number goes" }), active: z.boolean().default(true), priority: z.number().int().min(0).default(5) }),
  include: { _count: { select: { shipments: true } } }, fromDb: c => ({ ...c, shipmentCount: c._count?.shipments }),
  canDelete: async c => ((await prisma.shipment.count({ where: { courierId: c.id } })) ? "Courier has shipments: deactivate it instead" : null),
});

/* ================= shipments ================= */
export const shipments = Router();
shipments.get("/", can("shipping:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "updatedAt"], "updatedAt"); const where: any = {};
  if (lq.q) where.OR = [{ awb: { contains: lq.q } }, { order: { number: { contains: lq.q } } }];
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.type) where.type = String(req.query.type);
  if (req.query.courierId) where.courierId = Number(req.query.courierId);
  const [rows, total, counts] = await Promise.all([prisma.shipment.findMany({ where, include: { courier: true, order: { select: { id: true, number: true, address: true, paymentMethod: true, total: true, status: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.shipment.count({ where }), prisma.shipment.groupBy({ by: ["status"], _count: true })]);
  res.json({ ...paged(rows.map(s => ({ ...s, events: jp(s.events, []), order: { ...s.order, address: jp(s.order.address, {}) }, trackingUrl: s.courier?.tracking.replace("{awb}", s.awb) })), total, lq), counts: Object.fromEntries(counts.map(c => [c.status, c._count])) });
}));
shipments.get("/:id", can("shipping:view"), ah(async (req, res) => {
  const s = await prisma.shipment.findUnique({ where: { id: idParam(req) }, include: { courier: true, order: { include: { items: true, customer: true } } } }); if (!s) throw notFound("Shipment");
  res.json({ ...s, events: jp(s.events, []), order: { ...s.order, address: jp(s.order.address, {}) }, trackingUrl: s.courier?.tracking.replace("{awb}", s.awb) });
}));
shipments.post("/:id/pickup", can("shipping:manage"), ah(async (req, res) => {
  const { at } = parse(z.object({ at: z.coerce.date().refine(d => +d > Date.now() - 36e5, "Pick a time in the future") }), req.body);
  const s = await prisma.shipment.findUnique({ where: { id: idParam(req) } }); if (!s) throw notFound("Shipment");
  if (!["created", "pickup_scheduled"].includes(s.status)) throw badRequest("Pickup can only be scheduled before the parcel is collected");
  const evs = jp<object[]>(s.events, []); evs.push({ at: new Date(), status: "pickup_scheduled", note: `Pickup booked for ${at.toLocaleString("en-IN")} (simulated, courier not connected)` });
  const u = await prisma.shipment.update({ where: { id: s.id }, data: { status: "pickup_scheduled", pickupAt: at, events: js(evs) } });
  await logActivity(req, "shipment.pickup", "shipment", s.id, `Scheduled pickup for ${s.awb}`); res.json(u);
}));
shipments.post("/:id/update", can("shipping:manage"), ah(async (req, res) => {
  const d = parse(z.object({ status: z.enum(["exception", "failed", "rto", "in_transit", "delivered"]), note: z.string().min(3, "Describe what happened"), location: z.string().optional() }), req.body);
  const s = await prisma.shipment.findUnique({ where: { id: idParam(req) }, include: { order: true } }); if (!s) throw notFound("Shipment");
  // delivery for forward shipments goes through the order lifecycle so payments and points stay right
  if (d.status === "delivered" && s.type === "forward") { await transition(s.orderId, "delivered", { id: req.staff!.id, name: req.staff!.name }, { note: d.note }); return res.json(await prisma.shipment.findUnique({ where: { id: s.id } })); }
  const evs = jp<object[]>(s.events, []); evs.push({ at: new Date(), status: d.status, note: d.note, location: d.location ?? "" });
  const u = await prisma.shipment.update({ where: { id: s.id }, data: { status: d.status, exception: ["exception", "failed", "rto"].includes(d.status) ? d.note : null, attempts: d.status === "failed" ? { increment: 1 } : undefined, events: js(evs) } });
  await prisma.orderEvent.create({ data: { orderId: s.orderId, status: s.order.status, note: `Shipment ${s.awb}: ${d.status.replace("_", " ")} (${d.note})`, actor: req.staff!.name } });
  await logActivity(req, "shipment.update", "shipment", s.id, `${s.awb} → ${d.status}`); res.json(u);
}));
shipments.patch("/:id", can("shipping:manage"), ah(async (req, res) => {
  const d = parse(z.object({ courierId: z.number().int().optional(), weightGrams: z.number().int().positive().optional(), boxes: z.number().int().positive().optional() }), req.body);
  const s = await prisma.shipment.findUnique({ where: { id: idParam(req) } }); if (!s) throw notFound("Shipment");
  if (d.courierId && !["created", "pickup_scheduled"].includes(s.status)) throw badRequest("Courier can't change after pickup");
  res.json(await prisma.shipment.update({ where: { id: s.id }, data: d }));
}));
