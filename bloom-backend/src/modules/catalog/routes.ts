import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { crud } from "../../lib/crud.js";
import { toCsv, sendCsv } from "../../lib/csv.js";
import { can } from "../../middleware/auth.js";

const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/* ================= products ================= */
export const products = Router();

const variantIn = z.object({ id: z.number().int().optional(), sku: z.string().trim().min(3, "SKU is required"), title: z.string().trim().min(1), options: z.record(z.string(), z.string()).default({}), price: z.number().int().positive().nullable().optional(), barcode: z.string().optional().nullable(), lowStockAt: z.number().int().min(0).default(5), stock: z.number().int().min(0).optional() });
const productIn = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters"), slug: z.string().trim().regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and dashes only").optional(),
  description: z.string().default(""), status: z.enum(["draft", "published", "archived"]).default("draft"),
  categoryId: z.number().int().nullable().optional(), brandId: z.number().int().nullable().optional(), vendorId: z.number().int().nullable().optional(),
  price: z.number().int().positive("Price must be above 0"), mrp: z.number().int().positive(), costPrice: z.number().int().min(0).default(0), taxRate: z.number().int().min(0).max(28).default(18),
  hsn: z.string().optional().nullable(), badge: z.string().optional().nullable(), featured: z.boolean().default(false), weightGrams: z.number().int().min(1).default(500),
  specs: z.array(z.tuple([z.string(), z.string()])).default([]), attributes: z.record(z.string(), z.string()).default({}), tags: z.array(z.string()).default([]),
  seoTitle: z.string().max(70, "Keep SEO titles under 70 characters").optional().nullable(), seoDesc: z.string().max(160, "Keep SEO descriptions under 160 characters").optional().nullable(),
  images: z.array(z.object({ url: z.string().url("Enter a valid image URL"), alt: z.string().optional().nullable(), kind: z.enum(["image", "video"]).default("image") })).default([]),
  variants: z.array(variantIn).min(1, "Add at least one variant"),
}).refine(p => p.mrp >= p.price, { message: "MRP can't be lower than the selling price", path: ["mrp"] });

const stockOf = (v: any) => (v.inventory ?? []).reduce((s: number, i: any) => s + i.onHand - i.reserved, 0);
const productOut = (p: any) => ({
  ...p, specs: jp(p.specs, []), attributes: jp(p.attributes, {}), tags: jp(p.tags, []),
  variants: p.variants?.map((v: any) => ({ ...v, options: jp(v.options, {}), available: stockOf(v), onHand: (v.inventory ?? []).reduce((s: number, i: any) => s + i.onHand, 0), reserved: (v.inventory ?? []).reduce((s: number, i: any) => s + i.reserved, 0) })),
  stock: p.variants?.reduce((s: number, v: any) => s + stockOf(v), 0),
  rating: p.reviews?.length ? +(p.reviews.reduce((s: number, r: any) => s + r.rating, 0) / p.reviews.length).toFixed(1) : null,
});

products.get("/", can("products:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["name", "price", "createdAt", "updatedAt"], "createdAt");
  const where: any = {};
  if (lq.q) where.OR = [{ name: { contains: lq.q } }, { variants: { some: { sku: { contains: lq.q } } } }, { brand: { name: { contains: lq.q } } }];
  if (lq.status) where.status = { in: lq.status.split(",") };
  if (req.query.categoryId) { const id = Number(req.query.categoryId); where.AND = [{ OR: [{ categoryId: id }, { category: { parentId: id } }] }]; }
  if (req.query.brandId) where.brandId = Number(req.query.brandId);
  if (req.query.vendorId) where.vendorId = Number(req.query.vendorId);
  if (req.query.featured) where.featured = req.query.featured === "true";
  const [rows, total] = await Promise.all([
    prisma.product.findMany({ where, include: { category: true, brand: true, images: { orderBy: { position: "asc" }, take: 1 }, variants: { include: { inventory: true } }, reviews: { where: { status: "approved" }, select: { rating: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }),
    prisma.product.count({ where }),
  ]);
  res.json(paged(rows.map(productOut).map(p => ({ ...p, variants: undefined, variantCount: p.variants?.length, image: p.images[0]?.url })), total, lq));
}));

products.get("/export", can("products:view"), ah(async (_req, res) => {
  const rows = await prisma.productVariant.findMany({ include: { product: { include: { category: true, brand: true } }, inventory: true }, orderBy: { id: "asc" } });
  sendCsv(res, "bloom-products.csv", toCsv(rows.map(v => ({ sku: v.sku, product: v.product.name, variant: v.title, status: v.product.status, category: v.product.category?.name, brand: v.product.brand?.name, price: v.price ?? v.product.price, mrp: v.product.mrp, cost: v.product.costPrice, stock: stockOf(v) }))));
}));

/* bulk import: rows parsed from CSV by the admin (name, sku, price, mrp, category, brand, stock, status) */
products.post("/import", can("products:manage"), ah(async (req, res) => {
  const rows = parse(z.array(z.record(z.string(), z.any())).min(1).max(1000), req.body?.rows);
  const wh = await prisma.warehouse.findFirst({ where: { isDefault: true } });
  const [cats, brands] = await Promise.all([prisma.category.findMany(), prisma.brand.findMany()]);
  let created = 0, updated = 0; const errors: { row: number; error: string }[] = [];
  for (const [i, raw] of rows.entries()) {
    const n = (k: string) => Number(String(raw[k] ?? "").replace(/[₹,\s]/g, ""));
    const name = String(raw.name ?? raw.product ?? "").trim(); const sku = String(raw.sku ?? "").trim();
    if (name.length < 3 || sku.length < 3) { errors.push({ row: i + 2, error: "name and sku are required" }); continue; }
    if (!(n("price") > 0)) { errors.push({ row: i + 2, error: "price must be a number above 0" }); continue; }
    const existing = await prisma.productVariant.findUnique({ where: { sku } });
    if (existing) { await prisma.product.update({ where: { id: existing.productId }, data: { price: n("price"), mrp: Math.max(n("mrp") || n("price"), n("price")) } }); updated++; continue; }
    const cat = cats.find(c => c.name.toLowerCase() === String(raw.category ?? "").toLowerCase());
    const brand = brands.find(b => b.name.toLowerCase() === String(raw.brand ?? "").toLowerCase());
    let s = slug(name); if (await prisma.product.findUnique({ where: { slug: s } })) s = `${s}-${Date.now().toString(36)}`;
    await prisma.product.create({ data: { name, slug: s, status: ["draft", "published"].includes(raw.status) ? raw.status : "draft", price: n("price"), mrp: Math.max(n("mrp") || n("price"), n("price")), categoryId: cat?.id, brandId: brand?.id, variants: { create: [{ sku, title: String(raw.variant || "Default"), inventory: wh ? { create: [{ warehouseId: wh.id, onHand: Math.max(0, n("stock") || 0) }] } : undefined }] } } });
    created++;
  }
  await logActivity(req, "product.import", "product", null, `Imported products: ${created} created, ${updated} updated`);
  res.json({ created, updated, errors });
}));

products.get("/:id", can("products:view"), ah(async (req, res) => {
  const p = await prisma.product.findUnique({ where: { id: idParam(req) }, include: { category: true, brand: true, vendor: true, images: { orderBy: { position: "asc" } }, variants: { include: { inventory: { include: { warehouse: true } } } }, reviews: { orderBy: { createdAt: "desc" }, take: 20, include: { customer: true } } } });
  if (!p) throw notFound("Product");
  const sold = await prisma.orderItem.aggregate({ where: { variant: { productId: p.id }, order: { status: { notIn: ["cancelled", "failed"] } } }, _sum: { qty: true } });
  res.json({ ...productOut(p), sold: sold._sum.qty ?? 0 });
}));

async function saveProduct(req: import("express").Request, id?: number) {
  const d = parse(productIn, req.body);
  const s = d.slug || slug(d.name);
  const clash = await prisma.product.findFirst({ where: { slug: s, ...(id ? { NOT: { id } } : {}) } });
  if (clash) throw badRequest("Another product already uses this URL slug", [{ path: "slug", message: "Slug already in use" }]);
  const skus = d.variants.map(v => v.sku);
  if (new Set(skus).size !== skus.length) throw badRequest("Each variant needs a unique SKU", [{ path: "variants", message: "Duplicate SKU" }]);
  const skuClash = await prisma.productVariant.findFirst({ where: { sku: { in: skus }, ...(id ? { NOT: { productId: id } } : {}) } });
  if (skuClash) throw badRequest(`SKU ${skuClash.sku} is used by another product`, [{ path: "variants", message: `SKU ${skuClash.sku} already exists` }]);
  const wh = await prisma.warehouse.findFirst({ where: { isDefault: true } });
  const base = { name: d.name, slug: s, description: d.description, status: d.status, categoryId: d.categoryId ?? null, brandId: d.brandId ?? null, vendorId: d.vendorId ?? null, price: d.price, mrp: d.mrp, costPrice: d.costPrice, taxRate: d.taxRate, hsn: d.hsn, badge: d.badge, featured: d.featured, weightGrams: d.weightGrams, specs: js(d.specs), attributes: js(d.attributes), tags: js(d.tags), seoTitle: d.seoTitle, seoDesc: d.seoDesc };

  return prisma.$transaction(async tx => {
    const p = id ? await tx.product.update({ where: { id }, data: base }) : await tx.product.create({ data: base });
    await tx.productImage.deleteMany({ where: { productId: p.id } });
    if (d.images.length) await tx.productImage.createMany({ data: d.images.map((im, i) => ({ productId: p.id, url: im.url, alt: im.alt ?? null, kind: im.kind, position: i })) });
    const existing = await tx.productVariant.findMany({ where: { productId: p.id }, include: { orderItems: { take: 1 } } });
    const keep = new Set(d.variants.filter(v => v.id).map(v => v.id));
    for (const v of existing.filter(v => !keep.has(v.id))) {
      if (v.orderItems.length) throw badRequest(`Variant ${v.sku} has orders and can't be removed. Archive the product instead.`);
      await tx.inventoryItem.deleteMany({ where: { variantId: v.id } }); await tx.productVariant.delete({ where: { id: v.id } });
    }
    for (const v of d.variants) {
      const vd = { sku: v.sku, title: v.title, options: js(v.options), price: v.price ?? null, barcode: v.barcode ?? null, lowStockAt: v.lowStockAt };
      if (v.id && existing.some(e => e.id === v.id)) await tx.productVariant.update({ where: { id: v.id }, data: vd });
      else { const nv = await tx.productVariant.create({ data: { ...vd, productId: p.id } }); if (wh) { await tx.inventoryItem.create({ data: { variantId: nv.id, warehouseId: wh.id, onHand: v.stock ?? 0 } }); if (v.stock) await tx.stockMovement.create({ data: { variantId: nv.id, warehouseId: wh.id, qty: v.stock, type: "adjustment", reason: "Opening stock", staffId: req.staff!.id } }); } }
    }
    await tx.activityLog.create({ data: { staffId: req.staff!.id, staffName: req.staff!.name, action: id ? "product.update" : "product.create", entity: "product", entityId: String(p.id), summary: `${id ? "Updated" : "Created"} product ${p.name}` } });
    return p;
  });
}
products.post("/", can("products:manage"), ah(async (req, res) => res.status(201).json(await saveProduct(req))));
products.put("/:id", can("products:manage"), ah(async (req, res) => { const id = idParam(req); if (!(await prisma.product.findUnique({ where: { id } }))) throw notFound("Product"); res.json(await saveProduct(req, id)); }));

products.post("/bulk", can("products:manage"), ah(async (req, res) => {
  const { ids, action } = parse(z.object({ ids: z.array(z.number().int()).min(1), action: z.enum(["publish", "draft", "archive", "feature", "unfeature", "delete"]) }), req.body);
  if (action === "delete") {
    const withOrders = await prisma.product.findMany({ where: { id: { in: ids }, variants: { some: { orderItems: { some: {} } } } }, select: { id: true, name: true } });
    const del = ids.filter(id => !withOrders.some(p => p.id === id));
    for (const id of del) { await prisma.inventoryItem.deleteMany({ where: { variant: { productId: id } } }); await prisma.product.delete({ where: { id } }); }
    await logActivity(req, "product.bulk", "product", null, `Deleted ${del.length} products`);
    return res.json({ done: del.length, skipped: withOrders.map(p => `${p.name} has orders: archive it instead`) });
  }
  const data = action === "feature" ? { featured: true } : action === "unfeature" ? { featured: false } : { status: action === "publish" ? "published" : action === "draft" ? "draft" : "archived" };
  const r = await prisma.product.updateMany({ where: { id: { in: ids } }, data });
  await logActivity(req, "product.bulk", "product", null, `${action} ${r.count} products`);
  res.json({ done: r.count, skipped: [] });
}));

products.delete("/:id", can("products:manage"), ah(async (req, res) => {
  const id = idParam(req);
  const p = await prisma.product.findUnique({ where: { id }, include: { variants: { include: { orderItems: { take: 1 } } } } }); if (!p) throw notFound("Product");
  if (p.variants.some(v => v.orderItems.length)) throw badRequest("This product has orders, so it can't be deleted. Archive it instead.");
  await prisma.inventoryItem.deleteMany({ where: { variant: { productId: id } } });
  await prisma.product.delete({ where: { id } });
  await logActivity(req, "product.delete", "product", id, `Deleted product ${p.name}`);
  res.json({ ok: true });
}));

/* ================= categories ================= */
export const categories = Router();
const catIn = z.object({ name: z.string().trim().min(2), slug: z.string().regex(/^[a-z0-9-]+$/).optional(), image: z.string().url().optional().nullable().or(z.literal("")), parentId: z.number().int().nullable().optional(), position: z.number().int().default(0), active: z.boolean().default(true), attrs: z.array(z.string()).default([]), seoTitle: z.string().max(70).optional().nullable(), seoDesc: z.string().max(160).optional().nullable() });
const catOut = (c: any) => ({ ...c, attrs: jp(c.attrs, []), productCount: c._count?.products });
categories.get("/", can("catalog:view"), ah(async (_req, res) => {
  const all = await prisma.category.findMany({ include: { _count: { select: { products: true } } }, orderBy: [{ position: "asc" }, { name: "asc" }] });
  const tree = all.filter(c => !c.parentId).map(c => ({ ...catOut(c), children: all.filter(x => x.parentId === c.id).map(catOut) }));
  res.json({ data: all.map(catOut), tree });
}));
categories.get("/:id", can("catalog:view"), ah(async (req, res) => { const c = await prisma.category.findUnique({ where: { id: idParam(req) }, include: { _count: { select: { products: true } }, children: true } }); if (!c) throw notFound("Category"); res.json(catOut(c)); }));
categories.post("/", can("catalog:manage"), ah(async (req, res) => {
  const d = parse(catIn, req.body);
  const c = await prisma.category.create({ data: { ...d, image: d.image || null, slug: d.slug || slug(d.name), attrs: js(d.attrs) } });
  await logActivity(req, "category.create", "category", c.id, `Created category ${c.name}`); res.status(201).json(catOut(c));
}));
categories.patch("/:id", can("catalog:manage"), ah(async (req, res) => {
  const id = idParam(req); const d = parse(catIn.partial(), req.body);
  if (d.parentId === id) throw badRequest("A category can't be its own parent");
  if (d.parentId && (await prisma.category.findUnique({ where: { id: d.parentId } }))?.parentId) throw badRequest("Only two levels are supported: pick a top-level parent");
  const c = await prisma.category.update({ where: { id }, data: { ...d, image: d.image === "" ? null : d.image, attrs: d.attrs ? js(d.attrs) : undefined } });
  await logActivity(req, "category.update", "category", id, `Updated category ${c.name}`); res.json(catOut(c));
}));
categories.post("/reorder", can("catalog:manage"), ah(async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(z.number().int()) }), req.body);
  await prisma.$transaction(ids.map((id, i) => prisma.category.update({ where: { id }, data: { position: i } })));
  res.json({ ok: true });
}));
categories.delete("/:id", can("catalog:manage"), ah(async (req, res) => {
  const id = idParam(req);
  const c = await prisma.category.findUnique({ where: { id }, include: { _count: { select: { products: true, children: true } } } }); if (!c) throw notFound("Category");
  if (c._count.products || c._count.children) throw badRequest(`Move its ${c._count.products} product(s) and ${c._count.children} subcategories first`);
  await prisma.category.delete({ where: { id } }); await logActivity(req, "category.delete", "category", id, `Deleted category ${c.name}`); res.json({ ok: true });
}));

/* ================= brands ================= */
export const brands = crud({
  model: "brand", module: "catalog", entity: "brand", search: ["name"], sortable: ["name", "createdAt"], defaultSort: "name",
  schema: z.object({ name: z.string().trim().min(2), slug: z.string().regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and dashes"), about: z.string().optional().nullable(), logo: z.string().url().optional().nullable().or(z.literal("")), active: z.boolean().default(true) }),
  include: { _count: { select: { products: true } } },
  fromDb: b => ({ ...b, productCount: b._count?.products }),
  canDelete: async b => ((await prisma.product.count({ where: { brandId: b.id } })) ? "Brand has products: reassign them first" : null),
});

/* ================= reviews ================= */
export const reviews = Router();
reviews.get("/", can("products:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "rating"], "createdAt"); const where: any = {};
  if (lq.q) where.OR = [{ title: { contains: lq.q } }, { body: { contains: lq.q } }, { product: { name: { contains: lq.q } } }];
  if (lq.status) where.status = lq.status;
  if (req.query.rating) where.rating = Number(req.query.rating);
  const [rows, total] = await Promise.all([prisma.review.findMany({ where, include: { product: { select: { id: true, name: true } }, customer: { select: { id: true, name: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.review.count({ where })]);
  res.json(paged(rows, total, lq));
}));
reviews.patch("/:id", can("products:manage"), ah(async (req, res) => {
  const d = parse(z.object({ status: z.enum(["pending", "approved", "rejected"]).optional(), reply: z.string().max(1000).optional().nullable() }), req.body);
  const r = await prisma.review.update({ where: { id: idParam(req) }, data: d });
  await logActivity(req, "review.moderate", "review", r.id, `Review "${r.title}" ${d.status ?? "replied"}`); res.json(r);
}));
reviews.post("/bulk", can("products:manage"), ah(async (req, res) => {
  const { ids, status } = parse(z.object({ ids: z.array(z.number().int()).min(1), status: z.enum(["approved", "rejected"]) }), req.body);
  const r = await prisma.review.updateMany({ where: { id: { in: ids } }, data: { status } }); res.json({ done: r.count });
}));
reviews.delete("/:id", can("products:manage"), ah(async (req, res) => { await prisma.review.delete({ where: { id: idParam(req) } }); res.json({ ok: true }); }));
