import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, idParam, listQuery, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { crud } from "../../lib/crud.js";
import { can } from "../../middleware/auth.js";

/* ===== storefront content ===== */
export const pages = crud({
  model: "page", module: "storefront", entity: "page", search: ["title", "slug"], sortable: ["updatedAt", "title"], defaultSort: "updatedAt",
  schema: z.object({ title: z.string().trim().min(2), slug: z.string().regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and dashes"), content: z.string().min(1, "Add some content"), status: z.enum(["draft", "published"]).default("draft"), seoTitle: z.string().max(70).optional().nullable(), seoDesc: z.string().max(160).optional().nullable() }),
});
export const banners = crud({
  model: "banner", module: "storefront", entity: "banner", search: ["title"], sortable: ["position", "createdAt"], defaultSort: "position",
  filters: req => (req.query.placement ? { placement: String(req.query.placement) } : {}),
  schema: z.object({ title: z.string().trim().min(2), subtitle: z.string().optional().nullable(), image: z.string().url("Enter an image URL"), link: z.string().optional().nullable(), placement: z.enum(["home-hero", "home-promo", "category"]), position: z.number().int().default(0), active: z.boolean().default(true), startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional() }),
  toDb: d => { if (d.startsAt && d.endsAt && +new Date(d.endsAt) <= +new Date(d.startsAt)) throw badRequest("End date must be after the start date", [{ path: "endsAt", message: "Must be after start" }]); return d; },
});
export const navItems = crud({
  model: "navItem", module: "storefront", entity: "menu link", search: ["label", "href"], sortable: ["position"], defaultSort: "position",
  filters: req => (req.query.menu ? { menu: String(req.query.menu) } : {}),
  schema: z.object({ menu: z.enum(["header", "footer"]), label: z.string().trim().min(1), href: z.string().regex(/^(\/|https?:\/\/)/, "Start with / or https://"), position: z.number().int().default(0), parentId: z.number().int().nullable().optional() }),
});

/* homepage builder: ordered, toggleable sections */
export const homeSections = Router();
homeSections.get("/", can("storefront:view"), ah(async (_req, res) => res.json({ data: (await prisma.homeSection.findMany({ orderBy: { position: "asc" } })).map(s => ({ ...s, config: jp(s.config, {}) })) })));
homeSections.put("/", can("storefront:manage"), ah(async (req, res) => {
  const list = parse(z.array(z.object({ id: z.number().int(), title: z.string().trim().min(1), visible: z.boolean(), config: z.record(z.string(), z.any()).default({}) })).min(1), req.body?.sections);
  await prisma.$transaction(list.map((s, i) => prisma.homeSection.update({ where: { id: s.id }, data: { title: s.title, visible: s.visible, position: i, config: js(s.config) } })));
  await logActivity(req, "storefront.home", "home", null, `Updated homepage layout (${list.filter(s => s.visible).length} visible sections)`);
  res.json({ ok: true });
}));

/* ===== vendors (marketplace) ===== */
export const vendors = Router();
vendors.use(crud({
  model: "vendor", module: "vendors", entity: "vendor", search: ["name", "email"], sortable: ["name", "createdAt"], defaultSort: "createdAt",
  filters: req => (req.query.status ? { status: String(req.query.status) } : {}),
  schema: z.object({ name: z.string().trim().min(2), email: z.string().email(), phone: z.string().optional().nullable(), gstin: z.string().regex(/^[0-9A-Z]{15}$/, "GSTIN is 15 characters").optional().nullable().or(z.literal("")), status: z.enum(["pending", "approved", "suspended"]).default("pending"), commission: z.number().int().min(0).max(50).default(10), payoutInfo: z.string().optional().nullable() }),
  include: { _count: { select: { products: true } } }, fromDb: v => ({ ...v, productCount: v._count?.products }),
  canDelete: async v => ((await prisma.product.count({ where: { vendorId: v.id } })) ? "Vendor has products: suspend it instead" : null),
}));
vendors.get("/:id/orders", can("vendors:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["placedAt"], "placedAt"); const vendorId = idParam(req);
  const where = { variant: { product: { vendorId } } };
  const [rows, total] = await Promise.all([prisma.orderItem.findMany({ where, include: { order: { select: { id: true, number: true, status: true, placedAt: true } } }, orderBy: { id: "desc" }, skip: lq.skip, take: lq.pageSize }), prisma.orderItem.count({ where })]);
  const v = await prisma.vendor.findUniqueOrThrow({ where: { id: vendorId } });
  res.json(paged(rows.map(i => ({ ...i, gross: i.price * i.qty, commission: Math.round(i.price * i.qty * v.commission / 100) })), total, lq));
}));
export const settlements = Router();
settlements.get("/", can("vendors:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "payout"], "createdAt"); const where: any = {};
  if (lq.status) where.status = lq.status;
  if (req.query.vendorId) where.vendorId = Number(req.query.vendorId);
  const [rows, total] = await Promise.all([prisma.vendorSettlement.findMany({ where, include: { vendor: { select: { name: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.vendorSettlement.count({ where })]);
  res.json(paged(rows, total, lq));
}));
settlements.post("/:id/pay", can("vendors:manage"), ah(async (req, res) => {
  const s = await prisma.vendorSettlement.update({ where: { id: idParam(req) }, data: { status: "paid", paidAt: new Date() } });
  await logActivity(req, "vendor.payout", "settlement", s.id, `Marked settlement ${s.period} as paid (₹${s.payout})`); res.json(s);
}));
