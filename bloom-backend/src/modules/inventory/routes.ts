import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { crud } from "../../lib/crud.js";
import { toCsv, sendCsv } from "../../lib/csv.js";
import { can } from "../../middleware/auth.js";

/* ================= stock ================= */
export const inventory = Router();

/* One row per variant with totals and a per-warehouse breakdown.
   ?level=low|out|in  ?warehouseId=  ?q= (product name or SKU) */
async function stockRows(req: import("express").Request) {
  const q = String(req.query.q ?? "").trim();
  const wh = req.query.warehouseId ? Number(req.query.warehouseId) : undefined;
  const variants = await prisma.productVariant.findMany({
    where: q ? { OR: [{ sku: { contains: q } }, { product: { name: { contains: q } } }] } : {},
    include: { product: { select: { id: true, name: true, status: true, costPrice: true, price: true, images: { take: 1, orderBy: { position: "asc" } } } }, inventory: { include: { warehouse: true } } },
    orderBy: { id: "asc" },
  });
  const rows = variants.map(v => {
    const inv = wh ? v.inventory.filter(i => i.warehouseId === wh) : v.inventory;
    const onHand = inv.reduce((s, i) => s + i.onHand, 0), reserved = inv.reduce((s, i) => s + i.reserved, 0);
    const available = onHand - reserved;
    return { variantId: v.id, sku: v.sku, title: v.title, productId: v.product.id, product: v.product.name, status: v.product.status, image: v.product.images[0]?.url, onHand, reserved, available, lowStockAt: v.lowStockAt, value: onHand * (v.product.costPrice || Math.round(v.product.price * 0.55)), level: available <= 0 ? "out" : available <= v.lowStockAt ? "low" : "in", warehouses: inv.map(i => ({ warehouseId: i.warehouseId, code: i.warehouse.code, onHand: i.onHand, reserved: i.reserved, bin: i.bin })) };
  });
  return req.query.level ? rows.filter(r => r.level === req.query.level) : rows;
}
inventory.get("/stock", can("inventory:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["available", "onHand", "sku", "value"], "available");
  const rows = await stockRows(req);
  const key = lq.sort as "available"; rows.sort((a: any, b: any) => (a[key] > b[key] ? 1 : a[key] < b[key] ? -1 : 0) * (lq.dir === "asc" ? 1 : -1));
  const summary = { skus: rows.length, units: rows.reduce((s, r) => s + r.onHand, 0), reserved: rows.reduce((s, r) => s + r.reserved, 0), value: rows.reduce((s, r) => s + r.value, 0), low: rows.filter(r => r.level === "low").length, out: rows.filter(r => r.level === "out").length };
  res.json({ ...paged(rows.slice(lq.skip, lq.skip + lq.pageSize), rows.length, lq), summary });
}));
inventory.get("/stock/export", can("inventory:view"), ah(async (req, res) => {
  const rows = await stockRows(req);
  sendCsv(res, "bloom-stock.csv", toCsv(rows.map(r => ({ sku: r.sku, product: r.product, variant: r.title, onHand: r.onHand, reserved: r.reserved, available: r.available, lowStockAt: r.lowStockAt, value: r.value, level: r.level }))));
}));

inventory.post("/adjust", can("inventory:manage"), ah(async (req, res) => {
  const d = parse(z.object({ variantId: z.number().int(), warehouseId: z.number().int(), mode: z.enum(["add", "remove", "set"]), qty: z.number().int().min(0), reason: z.string().trim().min(3, "Give a reason (e.g. cycle count)") }), req.body);
  const out = await prisma.$transaction(async tx => {
    const cur = await tx.inventoryItem.findUnique({ where: { variantId_warehouseId: { variantId: d.variantId, warehouseId: d.warehouseId } } });
    const before = cur?.onHand ?? 0, reserved = cur?.reserved ?? 0;
    const after = d.mode === "add" ? before + d.qty : d.mode === "remove" ? before - d.qty : d.qty;
    if (after < reserved) throw badRequest(`On-hand can't go below the ${reserved} unit(s) reserved for open orders`);
    const inv = await tx.inventoryItem.upsert({ where: { variantId_warehouseId: { variantId: d.variantId, warehouseId: d.warehouseId } }, create: { variantId: d.variantId, warehouseId: d.warehouseId, onHand: after }, update: { onHand: after } });
    await tx.stockMovement.create({ data: { variantId: d.variantId, warehouseId: d.warehouseId, qty: after - before, type: "adjustment", reason: d.reason, staffId: req.staff!.id } });
    return { ...inv, before, after };
  });
  const v = await prisma.productVariant.findUnique({ where: { id: d.variantId } });
  await logActivity(req, "inventory.adjust", "inventory", d.variantId, `Stock ${v?.sku}: ${out.before} → ${out.after} (${d.reason})`);
  res.json(out);
}));

inventory.post("/transfer", can("inventory:manage"), ah(async (req, res) => {
  const d = parse(z.object({ variantId: z.number().int(), from: z.number().int(), to: z.number().int(), qty: z.number().int().positive(), note: z.string().optional() }), req.body);
  if (d.from === d.to) throw badRequest("Pick two different warehouses");
  const ref = `TR-${Date.now().toString(36).toUpperCase()}`;
  await prisma.$transaction(async tx => {
    const src = await tx.inventoryItem.findUnique({ where: { variantId_warehouseId: { variantId: d.variantId, warehouseId: d.from } } });
    const free = (src?.onHand ?? 0) - (src?.reserved ?? 0);
    if (free < d.qty) throw badRequest(`Only ${free} unit(s) are free to transfer from this warehouse`);
    await tx.inventoryItem.update({ where: { id: src!.id }, data: { onHand: { decrement: d.qty } } });
    await tx.inventoryItem.upsert({ where: { variantId_warehouseId: { variantId: d.variantId, warehouseId: d.to } }, create: { variantId: d.variantId, warehouseId: d.to, onHand: d.qty }, update: { onHand: { increment: d.qty } } });
    await tx.stockMovement.createMany({ data: [{ variantId: d.variantId, warehouseId: d.from, qty: -d.qty, type: "transfer-out", ref, reason: d.note, staffId: req.staff!.id }, { variantId: d.variantId, warehouseId: d.to, qty: d.qty, type: "transfer-in", ref, reason: d.note, staffId: req.staff!.id }] });
  });
  await logActivity(req, "inventory.transfer", "inventory", d.variantId, `Transferred ${d.qty} unit(s) (${ref})`);
  res.json({ ok: true, ref });
}));

inventory.get("/movements", can("inventory:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "qty"], "createdAt"); const where: any = {};
  if (req.query.type) where.type = { in: String(req.query.type).split(",") };
  if (req.query.variantId) where.variantId = Number(req.query.variantId);
  if (req.query.warehouseId) where.warehouseId = Number(req.query.warehouseId);
  if (lq.q) { const vs = await prisma.productVariant.findMany({ where: { OR: [{ sku: { contains: lq.q } }, { product: { name: { contains: lq.q } } }] }, select: { id: true } }); where.OR = [{ variantId: { in: vs.map(v => v.id) } }, { ref: { contains: lq.q } }]; }
  if (lq.from || lq.to) where.createdAt = { ...(lq.from ? { gte: lq.from } : {}), ...(lq.to ? { lte: lq.to } : {}) };
  const [rows, total] = await Promise.all([prisma.stockMovement.findMany({ where, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.stockMovement.count({ where })]);
  const [vs, whs, staff] = await Promise.all([prisma.productVariant.findMany({ where: { id: { in: rows.map(r => r.variantId) } }, include: { product: { select: { name: true } } } }), prisma.warehouse.findMany(), prisma.staffUser.findMany({ select: { id: true, name: true } })]);
  res.json(paged(rows.map(m => { const v = vs.find(x => x.id === m.variantId); return { ...m, sku: v?.sku, product: v ? `${v.product.name} (${v.title})` : "Deleted variant", warehouse: whs.find(w => w.id === m.warehouseId)?.code, staff: staff.find(s => s.id === m.staffId)?.name }; }), total, lq));
}));

/* ================= warehouses ================= */
export const warehouses = crud({
  model: "warehouse", module: "inventory", entity: "warehouse", search: ["name", "code", "city"], sortable: ["name", "createdAt"], defaultSort: "name",
  schema: z.object({ name: z.string().trim().min(3), code: z.string().trim().min(2).max(8).regex(/^[A-Z0-9-]+$/, "Capital letters, numbers, dashes"), address: z.string().min(5), city: z.string().min(2), pin: z.string().regex(/^\d{6}$/, "6-digit PIN code"), manager: z.string().optional().nullable(), phone: z.string().optional().nullable(), active: z.boolean().default(true), isDefault: z.boolean().default(false) }),
  include: { items: { select: { onHand: true, reserved: true } } },
  fromDb: w => ({ ...w, items: undefined, units: w.items?.reduce((s: number, i: any) => s + i.onHand, 0), reserved: w.items?.reduce((s: number, i: any) => s + i.reserved, 0) }),
  canDelete: async w => ((await prisma.inventoryItem.count({ where: { warehouseId: w.id, OR: [{ onHand: { gt: 0 } }, { reserved: { gt: 0 } }] } })) ? "Warehouse still holds stock: transfer it out first" : w.isDefault ? "Make another warehouse the default first" : null),
});

/* ================= suppliers ================= */
export const suppliers = Router();
suppliers.use(crud({
  model: "supplier", module: "suppliers", entity: "supplier", search: ["name", "contact", "email"], sortable: ["name", "createdAt"], defaultSort: "name",
  schema: z.object({ name: z.string().trim().min(2), contact: z.string().optional().nullable(), email: z.string().email().optional().nullable().or(z.literal("")), phone: z.string().optional().nullable(), gstin: z.string().regex(/^[0-9A-Z]{15}$/, "GSTIN is 15 characters").optional().nullable().or(z.literal("")), address: z.string().optional().nullable(), terms: z.string().default("Net 30"), active: z.boolean().default(true) }),
  include: { _count: { select: { orders: true } }, orders: { select: { total: true, status: true } }, payments: { select: { amount: true } } },
  fromDb: s => { const billed = (s.orders ?? []).filter((o: any) => ["received", "partial"].includes(o.status)).reduce((a: number, o: any) => a + o.total, 0); const paid = (s.payments ?? []).reduce((a: number, p: any) => a + p.amount, 0); return { ...s, orders: undefined, payments: undefined, poCount: s._count?.orders, billed, paid, due: Math.max(0, billed - paid) }; },
  canDelete: async s => ((await prisma.purchaseOrder.count({ where: { supplierId: s.id } })) ? "Supplier has purchase orders: mark it inactive instead" : null),
}));
export const supplierPayments = Router();
supplierPayments.get("/", can("suppliers:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "amount"], "createdAt"); const where: any = {};
  if (req.query.supplierId) where.supplierId = Number(req.query.supplierId);
  if (lq.q) where.OR = [{ ref: { contains: lq.q } }, { poNumber: { contains: lq.q } }, { supplier: { name: { contains: lq.q } } }];
  const [rows, total] = await Promise.all([prisma.supplierPayment.findMany({ where, include: { supplier: { select: { name: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.supplierPayment.count({ where })]);
  res.json(paged(rows, total, lq));
}));
supplierPayments.post("/", can("suppliers:manage"), ah(async (req, res) => {
  const d = parse(z.object({ supplierId: z.number().int(), amount: z.number().int().positive(), method: z.enum(["NEFT", "RTGS", "UPI", "Cheque", "Cash"]), ref: z.string().optional(), poNumber: z.string().optional() }), req.body);
  const p = await prisma.supplierPayment.create({ data: d });
  await logActivity(req, "supplier.payment", "supplier", d.supplierId, `Recorded supplier payment ₹${d.amount}`); res.status(201).json(p);
}));

/* ================= purchase orders ================= */
export const purchaseOrders = Router();
const lineIn = z.object({ variantId: z.number().int(), qty: z.number().int().positive(), cost: z.number().int().min(0) });
const poOut = (p: any) => ({ ...p, lines: jp(p.lines, []) });
purchaseOrders.get("/", can("inventory:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "total", "expectedAt"], "createdAt"); const where: any = {};
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.supplierId) where.supplierId = Number(req.query.supplierId);
  if (lq.q) where.OR = [{ number: { contains: lq.q } }, { supplier: { name: { contains: lq.q } } }];
  const [rows, total] = await Promise.all([prisma.purchaseOrder.findMany({ where, include: { supplier: { select: { id: true, name: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.purchaseOrder.count({ where })]);
  res.json(paged(rows.map(poOut), total, lq));
}));
purchaseOrders.get("/receipts", can("inventory:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt"], "createdAt");
  const [rows, total] = await Promise.all([prisma.goodsReceipt.findMany({ include: { po: { include: { supplier: { select: { name: true } } } } }, orderBy: { createdAt: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.goodsReceipt.count()]);
  res.json(paged(rows.map(g => ({ ...g, lines: jp(g.lines, []), units: jp<{ qty: number }[]>(g.lines, []).reduce((s, l) => s + l.qty, 0) })), total, lq));
}));
purchaseOrders.get("/:id", can("inventory:view"), ah(async (req, res) => {
  const p = await prisma.purchaseOrder.findUnique({ where: { id: idParam(req) }, include: { supplier: true, receipts: true } }); if (!p) throw notFound("Purchase order");
  const warehouse = await prisma.warehouse.findUnique({ where: { id: p.warehouseId } });
  res.json({ ...poOut(p), warehouse, receipts: p.receipts.map(g => ({ ...g, lines: jp(g.lines, []) })) });
}));
async function buildLines(lines: z.infer<typeof lineIn>[]) {
  const vs = await prisma.productVariant.findMany({ where: { id: { in: lines.map(l => l.variantId) } }, include: { product: { select: { name: true } } } });
  return lines.map(l => { const v = vs.find(x => x.id === l.variantId); if (!v) throw badRequest("Unknown variant in lines"); return { variantId: v.id, sku: v.sku, title: `${v.product.name} (${v.title})`, qty: l.qty, received: 0, cost: l.cost }; });
}
purchaseOrders.post("/", can("inventory:manage"), ah(async (req, res) => {
  const d = parse(z.object({ supplierId: z.number().int(), warehouseId: z.number().int(), expectedAt: z.coerce.date().optional(), notes: z.string().optional(), lines: z.array(lineIn).min(1, "Add at least one line") }), req.body);
  const lines = await buildLines(d.lines);
  const p = await prisma.purchaseOrder.create({ data: { number: `PO-${1001 + (await prisma.purchaseOrder.count())}`, supplierId: d.supplierId, warehouseId: d.warehouseId, expectedAt: d.expectedAt, notes: d.notes, lines: js(lines), total: lines.reduce((s, l) => s + l.qty * l.cost, 0) } });
  await logActivity(req, "po.create", "purchase-order", p.id, `Created ${p.number}`); res.status(201).json(poOut(p));
}));
purchaseOrders.patch("/:id", can("inventory:manage"), ah(async (req, res) => {
  const id = idParam(req); const p = await prisma.purchaseOrder.findUnique({ where: { id } }); if (!p) throw notFound("Purchase order");
  const d = parse(z.object({ status: z.enum(["draft", "sent", "cancelled"]).optional(), expectedAt: z.coerce.date().optional(), notes: z.string().optional(), lines: z.array(lineIn).min(1).optional() }), req.body);
  if (d.lines && p.status !== "draft") throw badRequest("Only draft purchase orders can change their lines");
  if (d.status === "cancelled" && ["partial", "received"].includes(p.status)) throw badRequest("Stock has already been received against this PO");
  const lines = d.lines ? await buildLines(d.lines) : undefined;
  const u = await prisma.purchaseOrder.update({ where: { id }, data: { status: d.status, expectedAt: d.expectedAt, notes: d.notes, lines: lines ? js(lines) : undefined, total: lines ? lines.reduce((s, l) => s + l.qty * l.cost, 0) : undefined } });
  await logActivity(req, "po.update", "purchase-order", id, `${p.number}${d.status ? ` → ${d.status}` : " updated"}`); res.json(poOut(u));
}));
/* goods received note: adds stock to the PO's warehouse */
purchaseOrders.post("/:id/receive", can("inventory:manage"), ah(async (req, res) => {
  const id = idParam(req);
  const d = parse(z.object({ lines: z.array(z.object({ variantId: z.number().int(), qty: z.number().int().min(0) })).min(1), note: z.string().optional() }), req.body);
  const out = await prisma.$transaction(async tx => {
    const p = await tx.purchaseOrder.findUnique({ where: { id } }); if (!p) throw notFound("Purchase order");
    if (!["sent", "partial"].includes(p.status)) throw badRequest("Mark the PO as sent before receiving stock");
    const lines = jp<{ variantId: number; qty: number; received: number }[]>(p.lines, []);
    for (const r of d.lines.filter(x => x.qty > 0)) {
      const l = lines.find(x => x.variantId === r.variantId); if (!l) throw badRequest("Variant is not on this PO");
      if (l.received + r.qty > l.qty) throw badRequest(`Receiving ${r.qty} would exceed the ${l.qty - l.received} still due for ${(l as any).sku}`);
      l.received += r.qty;
      await tx.inventoryItem.upsert({ where: { variantId_warehouseId: { variantId: r.variantId, warehouseId: p.warehouseId } }, create: { variantId: r.variantId, warehouseId: p.warehouseId, onHand: r.qty }, update: { onHand: { increment: r.qty } } });
      await tx.stockMovement.create({ data: { variantId: r.variantId, warehouseId: p.warehouseId, qty: r.qty, type: "receipt", ref: p.number, staffId: req.staff!.id } });
    }
    const status = lines.every(l => l.received >= l.qty) ? "received" : "partial";
    await tx.goodsReceipt.create({ data: { poId: id, lines: js(d.lines.filter(x => x.qty > 0)), note: d.note } });
    return tx.purchaseOrder.update({ where: { id }, data: { lines: js(lines), status } });
  });
  await logActivity(req, "po.receive", "purchase-order", id, `Received stock on ${out.number} (${out.status})`);
  res.json(poOut(out));
}));
