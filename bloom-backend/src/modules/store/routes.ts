/* Public storefront API (/api/store). No staff login: this is what the B2C shop calls.
   - Read-only catalogue, branding and checkout settings (only published / active records).
   - Order placement: prices, coupon, shipping and stock are all re-checked here; the shop's numbers are never trusted.
   - Order lookups and actions need the order number AND the email it was placed with, like a guest "track order" form.
   Payments are simulated: no gateway is called. */
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, HttpError, notFound, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { getSetting } from "../../lib/settings.js";
import { notifyAdmins } from "../../lib/activity.js";
import { transition } from "../orders/lifecycle.js";
import { activeRules, autoDiscount, flashIndex, flashSales, salePrice, shipFee, zoneFor, zones } from "./content.js";
import { accountRoutes, currentCustomer, redeemable } from "./account.js";

const r = Router();

/* Small in-memory limit on writes (orders, reviews, tickets): 30 per minute per address. */
const hits = new Map<string, { n: number; at: number }>();
r.use((req, _res, next) => {
  if (req.method === "GET" || process.env.NODE_ENV === "test") return next(); // the test suite makes many writes from one address
  const weight = req.path.endsWith("/lookup") ? 0.2 : 1; // status checks are frequent and cheap
  const key = req.ip ?? "?"; const now = Date.now(); const h = hits.get(key);
  if (!h || now - h.at > 60_000) hits.set(key, { n: weight, at: now });
  else if ((h.n += weight) > 30) return next(new HttpError(429, "Too many requests. Wait a minute and try again."));
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.at > 60_000) hits.delete(k);
  next();
});
r.use("/account", accountRoutes(publicOrder)); // customer sign-in, addresses, wishlist, points, order history
const SYSTEM = { name: "Storefront" };
const PLACEHOLDER = "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700"><rect width="100%" height="100%" fill="#ece8e4"/></svg>`);
const EXPRESS_FEE = 99, SCHEDULED_FEE = 29;
const OPEN_FOR_CANCEL = ["placed", "payment_verified", "confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship"];

/* ---------- catalogue ---------- */
async function catalogue() {
  const [cats, brands, products, sold, ratings, coupons, sales] = await Promise.all([
    prisma.category.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { id: "asc" }] }),
    prisma.brand.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    prisma.product.findMany({ where: { status: "published" }, orderBy: { id: "asc" }, include: { images: { orderBy: { position: "asc" } }, variants: { orderBy: { id: "asc" }, include: { inventory: true } }, category: { include: { parent: true } }, brand: true } }),
    prisma.orderItem.groupBy({ by: ["variantId"], _sum: { qty: true }, where: { order: { status: { notIn: ["cancelled", "failed"] } } } }),
    prisma.review.groupBy({ by: ["productId"], _avg: { rating: true }, _count: true, where: { status: "approved" } }),
    prisma.coupon.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    flashSales(),
  ]);
  const flash = flashIndex(sales);
  const waiting = await unreservedDemand(products.flatMap(p => p.variants.map(v => v.id)));
  const top = cats.filter(c => !c.parentId);
  const now = new Date();
  const soldBy = new Map(sold.map(s => [s.variantId, s._sum.qty ?? 0]));
  const rateBy = new Map(ratings.map(x => [x.productId, x]));
  const subSlug = (c: { slug: string; parent?: { slug: string } | null }) => (c.parent && c.slug.startsWith(c.parent.slug + "-") ? c.slug.slice(c.parent.slug.length + 1) : c.slug);

  return {
    flashSales: sales.map(({ id, name, discount, startsAt, endsAt, productIds, live }) => ({ id, name, discount, startsAt, endsAt, productIds, live })),
    categories: top.map(c => ({ id: c.id, name: c.name, slug: c.slug, img: c.image || PLACEHOLDER, seoTitle: c.seoTitle, seoDesc: c.seoDesc, subs: cats.filter(s => s.parentId === c.id).map(s => ({ name: s.name, slug: subSlug({ slug: s.slug, parent: c }) })) })),
    brands: brands.map(b => {
      const since = b.about?.match(/Founded ([^.]+)\./)?.[1] ?? b.createdAt.getFullYear().toString();
      return { id: b.id, name: b.name, slug: b.slug, about: (b.about ?? "").replace(/\s*Founded [^.]+\.\s*$/, ""), since, logo: b.logo, hue: (b.id * 67) % 360 };
    }),
    products: products.map(p => {
      const top = p.category?.parent ?? p.category; const sub = p.category?.parent ? p.category : null;
      const fs = flash.get(p.id); // a live flash sale lowers the price everywhere, including at checkout
      const variants = p.variants.map(v => {
        const o = jp<Record<string, string>>(v.options, {});
        return { id: v.id, sku: v.sku, color: o.Colour ?? o.Color ?? null, size: o.Size ?? null, price: salePrice(v.price ?? p.price, fs?.discount), stock: Math.max(0, v.inventory.reduce((a, i) => a + i.onHand - i.reserved, 0) - (waiting.get(v.id) ?? 0)) };
      });
      const rv = rateBy.get(p.id);
      const images = p.images.filter(i => i.kind === "image").map(i => i.url);
      const sizes = [...new Set(variants.map(v => v.size).filter(Boolean))] as string[];
      return {
        id: p.id, name: p.name, slug: p.slug, taxRate: p.taxRate,
        cat: top?.name ?? "Other", catSlug: top?.slug ?? "other", sub: sub?.name ?? "", subSlug: sub ? subSlug({ slug: sub.slug, parent: top }) : "",
        brand: p.brand?.name ?? "", brandSlug: p.brand?.slug ?? "",
        sku: variants[0]?.sku.split("-").slice(0, 3).join("-") ?? `BL-${p.id}`,
        price: salePrice(p.price, fs?.discount), mrp: Math.max(p.mrp, p.price), badge: fs ? "Flash sale" : p.badge, featured: p.featured,
        flash: fs ? { name: fs.name, discount: fs.discount, endsAt: fs.endsAt } : null,
        catSlugs: [top?.slug, p.category?.slug].filter(Boolean), seoTitle: p.seoTitle, seoDesc: p.seoDesc,
        rating: rv?._avg.rating ? Math.round(rv._avg.rating * 10) / 10 : 0, reviews: rv?._count ?? 0,
        stock: variants.reduce((a, v) => a + v.stock, 0), sold: variants.reduce((a, v) => a + (soldBy.get(v.id) ?? 0), 0),
        createdAt: p.createdAt.getTime(),
        img: images[0] ?? top?.image ?? PLACEHOLDER, gallery: images.length ? images : [top?.image ?? PLACEHOLDER],
        colors: [...new Set(variants.map(v => v.color).filter(Boolean))], sizes: sizes.length ? sizes : null,
        specs: jp<[string, string][]>(p.specs, []), desc: p.description,
        variants,
      };
    }),
    coupons: coupons.filter(c => (!c.startsAt || c.startsAt <= now) && (!c.endsAt || c.endsAt >= now) && (c.usageLimit == null || c.used < c.usageLimit))
      .map(c => ({ code: c.code, title: c.title, min: c.minOrder, type: c.type, value: c.value, max: c.maxDiscount ?? undefined, expires: c.endsAt ? c.endsAt.toISOString().slice(0, 10) : null })),
  };
}

/* ---------- storefront content (Storefront management in Supervision) ---------- */
async function content() {
  const now = new Date();
  const [sections, banners, nav, pages, seo, reviews] = await Promise.all([
    prisma.homeSection.findMany({ orderBy: { position: "asc" } }),
    prisma.banner.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { id: "asc" }] }),
    prisma.navItem.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] }),
    prisma.page.findMany({ where: { status: "published" }, orderBy: { id: "asc" } }),
    getSetting("seo"),
    prisma.review.findMany({ where: { status: "approved", rating: { gte: 4 } }, orderBy: { createdAt: "desc" }, take: 8, include: { customer: { select: { name: true, addresses: { select: { city: true }, take: 1 } } } } }),
  ]);
  const menu = (m: string) => {
    const items = nav.filter(n => n.menu === m);
    return items.filter(n => !n.parentId || !items.some(p => p.id === n.parentId)).map(n => ({ label: n.label, href: n.href, children: items.filter(c => c.parentId === n.id).map(c => ({ label: c.label, href: c.href })) }));
  };
  const live = (b: { startsAt: Date | null; endsAt: Date | null }) => (!b.startsAt || b.startsAt <= now) && (!b.endsAt || b.endsAt >= now);
  const shortName = (n: string) => { const [a, b] = n.split(/\s+/); return b ? `${a} ${b[0]}.` : a; };
  return {
    sections: sections.map(s => ({ type: s.type, title: s.title, visible: s.visible, position: s.position })),
    banners: banners.filter(live).map(b => ({ id: b.id, title: b.title, subtitle: b.subtitle, image: b.image, link: b.link, placement: b.placement })),
    nav: { header: menu("header"), footer: menu("footer") },
    pages: pages.map(p => ({ slug: p.slug, title: p.title, content: p.content, updatedAt: p.updatedAt.getTime(), seoTitle: p.seoTitle, seoDesc: p.seoDesc })),
    seo: { title: seo.title, description: seo.description, ogImage: seo.ogImage, robots: seo.robots },
    testimonials: reviews.filter(r => r.customer).map(r => [shortName(r.customer!.name), r.customer!.addresses[0]?.city ?? "Verified buyer", r.body]),
  };
}

r.get("/bootstrap", ah(async (_req, res) => {
  const [cat, general, branding, theme, checkout, social, orders, site, rules, zoneList, tax] = await Promise.all([catalogue(), getSetting("general"), getSetting("branding"), getSetting("theme"), getSetting("checkout"), getSetting("social"), getSetting("orders"), content(), activeRules(), zones(), getSetting("tax")]);
  res.set("Cache-Control", "no-store");
  res.json({
    ...cat,
    content: site,
    rules: rules.filter(x => x.kind !== "group").map(({ name, kind, target, type, value }) => ({ name, kind, target, type, value })), // group rules depend on the signed-in customer: applied at order time
    zones: zoneList,
    store: {
      name: general.storeName, tagline: general.tagline, company: general.legalName, email: general.email, phone: general.phone, address: general.address, orderPrefix: general.orderPrefix,
      colors: { brand1: branding.primary, brand2: branding.secondary, mid: branding.accent },
      socials: [["Instagram", social.instagram], ["Facebook", social.facebook], ["X", social.x], ["YouTube", social.youtube]].filter(([, u]) => u),
      announcement: theme.announcementOn ? theme.announcement : "",
    },
    checkout: { codEnabled: checkout.codEnabled, codMaxOrder: checkout.codMaxOrder, codFee: checkout.codFee, freeShippingAbove: checkout.freeShippingAbove, standardFee: checkout.standardFee, expressFee: EXPRESS_FEE, scheduledFee: SCHEDULED_FEE, returnDays: orders.returnDays,
      minOrder: Number(checkout.minOrder) || 0, guestCheckout: checkout.guestCheckout, pointsEnabled: checkout.pointsEnabled, pointsPer100: checkout.pointsPer100, maxPointsPct: checkout.maxPointsPct, gstEnabled: tax.gstEnabled, taxRate: tax.defaultRate },
    at: Date.now(),
  });
}));

/* ---------- pricing (shared by quote and order) ---------- */
const lineSchema = z.object({ productId: z.number().int().positive(), variantId: z.number().int().positive().optional(), color: z.string().max(60).nullish(), size: z.string().max(60).nullish(), qty: z.number().int().min(1).max(20) });
export const cartSchema = z.object({
  items: z.array(lineSchema).min(1).max(50),
  delivery: z.union([z.number().int().positive(), z.enum(["std", "exp", "sch"])]).default("std"), // a shipping method id, or the old fixed options
  payment: z.enum(["card", "upi", "net", "wallet", "cod"]),
  coupon: z.string().trim().max(40).nullish(),
  address: z.object({ state: z.string().max(60).optional(), pin: z.string().max(10).optional() }).passthrough().optional(),
  email: z.string().trim().toLowerCase().email().max(120).optional(),
});

async function price(input: z.infer<typeof cartSchema>, ctx: { address?: { state?: string; pin?: string }; email?: string } = {}) {
  const [checkout, sales, rules, zoneList, tax] = await Promise.all([getSetting("checkout"), flashSales(), activeRules(), zones(), getSetting("tax")]);
  const flash = flashIndex(sales);
  const ids = [...new Set(input.items.map(i => i.productId))];
  const products = await prisma.product.findMany({ where: { id: { in: ids }, status: "published" }, include: { variants: { include: { inventory: true } }, images: { orderBy: { position: "asc" }, take: 1 }, category: { include: { parent: true } }, brand: true } });
  const waiting = await unreservedDemand(products.flatMap(p => p.variants.map(v => v.id)));
  const need = new Map<number, number>();
  const lines = input.items.map(i => {
    const p = products.find(x => x.id === i.productId);
    if (!p) throw new HttpError(409, "An item in your bag is no longer available. Remove it and try again.");
    const opt = (v: (typeof p.variants)[number]) => jp<Record<string, string>>(v.options, {});
    const v = (i.variantId && p.variants.find(x => x.id === i.variantId))
      || p.variants.find(x => (!i.color || (opt(x).Colour ?? opt(x).Color) === i.color) && (!i.size || opt(x).Size === i.size))
      || p.variants[0];
    if (!v) throw new HttpError(409, `${p.name} can't be ordered right now.`);
    need.set(v.id, (need.get(v.id) ?? 0) + i.qty);
    const avail = Math.max(0, v.inventory.reduce((a, x) => a + x.onHand - x.reserved, 0) - (waiting.get(v.id) ?? 0));
    if (avail < need.get(v.id)!) throw new HttpError(409, avail > 0 ? `Only ${avail} left of ${p.name}${v.title ? ` (${v.title})` : ""}. Lower the quantity and try again.` : `${p.name}${v.title ? ` (${v.title})` : ""} just sold out. Remove it and try again.`);
    const catSlugs = [p.category?.parent?.slug, p.category?.slug].filter(Boolean) as string[];
    return { variantId: v.id, sku: v.sku, name: p.name, options: v.title, image: p.images[0]?.url ?? null, price: salePrice(v.price ?? p.price, flash.get(p.id)?.discount), qty: i.qty, _rule: { productId: p.id, catSlugs, brandSlug: p.brand?.slug ?? "" }, _taxRate: p.taxRate };
  });
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const minOrder = Number(checkout.minOrder) || 0; // Checkout settings in Supervision
  if (minOrder && subtotal < minOrder) throw badRequest(`The minimum order is ₹${minOrder.toLocaleString("en-IN")}. Add a little more to your bag.`);

  // delivery: a shipping method from the zone that covers the address (Shipping › Zones in Supervision)
  let ship: number; let deliveryLabel: string | null = null; let methodCod = true;
  if (typeof input.delivery === "number") {
    const zone = ctx.address ? zoneFor(zoneList, ctx.address) : null;
    const m = zone?.methods.find(x => x.id === input.delivery);
    if (!m) throw badRequest("That delivery option isn't available for this address. Choose another one.");
    ship = shipFee(m, subtotal); deliveryLabel = m.name; methodCod = m.codAllowed;
  } else ship = input.delivery === "exp" ? EXPRESS_FEE : input.delivery === "sch" ? SCHEDULED_FEE : subtotal >= checkout.freeShippingAbove ? 0 : checkout.standardFee;

  // automatic discounts (Marketing › Discount rules); customer-group rules need the buyer's group
  const group = ctx.email ? (await prisma.customer.findUnique({ where: { email: ctx.email }, select: { group: { select: { name: true } } } }))?.group?.name : null;
  const auto = autoDiscount(rules, lines.map(l => ({ ...l._rule, price: l.price, qty: l.qty })), group);
  let discount = auto.amount; let couponCode: string | null = null; let couponId: number | null = null;
  if (input.coupon) {
    const now = new Date();
    const c = await prisma.coupon.findUnique({ where: { code: input.coupon.toUpperCase() } });
    if (!c || !c.active || (c.startsAt && c.startsAt > now) || (c.endsAt && c.endsAt < now) || (c.usageLimit != null && c.used >= c.usageLimit)) throw badRequest(`Coupon ${input.coupon.toUpperCase()} isn't valid any more. Remove it and try again.`);
    if (subtotal < c.minOrder) throw badRequest(`Coupon ${c.code} needs an order of at least ₹${c.minOrder}.`);
    if (c.type === "pct") discount += Math.min(c.maxDiscount ?? Infinity, Math.round(subtotal * c.value / 100));
    if (c.type === "flat") discount += c.value;
    if (c.type === "ship") ship = 0;
    couponCode = c.code; couponId = c.id;
  }
  discount = Math.min(discount, subtotal);
  if (input.payment === "cod" && !methodCod) throw badRequest(`Cash on delivery isn't available with ${deliveryLabel} delivery.`);
  if (input.payment === "cod" && (!checkout.codEnabled || subtotal > checkout.codMaxOrder)) throw badRequest(checkout.codEnabled ? `Cash on delivery is available for orders up to ₹${checkout.codMaxOrder}.` : "Cash on delivery isn't available right now.");
  const codFee = input.payment === "cod" ? checkout.codFee : 0;
  const total = Math.max(0, subtotal - discount + ship + codFee);
  /* GST included in the total: each line at its product's rate after its share of the discount (and of any points
     spent), delivery and COD fees at the store's default rate. Prices include tax, so the total never changes. */
  const taxFor = (pointsUsed = 0) => {
    if (!tax.gstEnabled) return 0;
    const off = Math.min(subtotal, discount + pointsUsed);
    const goods = lines.reduce((a, l) => { const g = l.price * l.qty * (subtotal ? 1 - off / subtotal : 0); return a + (g - g / (1 + l._taxRate / 100)); }, 0);
    const fees = ship + codFee;
    return Math.round(goods + (fees - fees / (1 + tax.defaultRate / 100)));
  };
  return { lines: lines.map(({ _rule, _taxRate, ...l }) => l), subtotal, discount, autoDiscount: auto, shippingFee: ship, codFee, total, tax: taxFor(), taxFor, couponCode, couponId, deliveryLabel };
}

/* Units already sold on placed orders that the warehouse hasn't reserved yet (reservation happens when staff
   move an order to "Inventory reserved"). Counting them stops the last unit being sold twice. */
const UNRESERVED = ["placed", "payment_verified", "confirmed"];
async function unreservedDemand(variantIds: number[]) {
  if (!variantIds.length) return new Map<number, number>();
  const g = await prisma.orderItem.groupBy({ by: ["variantId"], _sum: { qty: true }, where: { variantId: { in: variantIds }, order: { status: { in: UNRESERVED } } } });
  return new Map(g.map(x => [x.variantId as number, x._sum.qty ?? 0]));
}

r.post("/quote", ah(async (req, res) => {
  const d = parse(cartSchema, req.body);
  const q = await price(d, { address: d.address, email: d.email });
  res.json({ subtotal: q.subtotal, discount: q.discount, autoDiscount: q.autoDiscount, shippingFee: q.shippingFee, codFee: q.codFee, total: q.total, tax: q.tax });
}));

/* ---------- orders ---------- */
const email = z.string().trim().toLowerCase().email().max(120);
export const orderSchema = cartSchema.extend({
  customer: z.object({ name: z.string().trim().min(2).max(80), email, phone: z.string().trim().max(20).optional() }),
  address: z.object({ name: z.string().trim().min(2).max(80), phone: z.string().trim().min(6).max(20), line: z.string().trim().min(3).max(200), city: z.string().trim().min(2).max(60), state: z.string().trim().min(2).max(60), pin: z.string().trim().min(4).max(10), label: z.string().max(20).optional(), landmark: z.string().max(100).optional() }),
  deliveryLabel: z.string().max(60).optional(),
  points: z.number().int().min(0).max(1_000_000).optional(), // signed-in customers only
});

async function nextOrderNumber(prefix: string) {
  let n = 10001 + (await prisma.order.count());
  while (await prisma.order.findUnique({ where: { number: `${prefix}${n}` }, select: { id: true } })) n++;
  return `${prefix}${n}`;
}

r.post("/orders", ah(async (req, res) => {
  const d = parse(orderSchema, req.body);
  const session = await currentCustomer(req);
  if (session) d.customer.email = session.email; // signed in: the order always goes to this account
  else if (!(await getSetting("checkout")).guestCheckout) throw new HttpError(401, "Please sign in or create an account to place your order.");
  const q = await price(d, { address: d.address, email: d.customer.email });
  const pointsUsed = session && d.points ? await redeemable(session.id, d.points, q.subtotal - q.discount) : 0;
  if (pointsUsed) { q.total -= pointsUsed; q.tax = q.taxFor(pointsUsed); }
  const [general, orderCfg] = await Promise.all([getSetting("general"), getSetting("orders")]);

  let customer = await prisma.customer.findUnique({ where: { email: d.customer.email } });
  if (customer?.blocked) throw new HttpError(403, "This account can't place orders right now. Please contact support.");
  customer = customer
    ? await prisma.customer.update({ where: { id: customer.id }, data: { lastSeen: new Date(), phone: customer.phone || d.customer.phone || d.address.phone } })
    : await prisma.customer.create({ data: { name: d.customer.name, email: d.customer.email, phone: d.customer.phone || d.address.phone, lastSeen: new Date() } });

  const prepaid = d.payment !== "cod";
  const number = await nextOrderNumber(general.orderPrefix || "BL");
  const order = await prisma.$transaction(async tx => {
    const o = await tx.order.create({
      data: {
        number, customerId: customer!.id, status: "placed", paymentMethod: d.payment, paymentStatus: "pending", channel: "web",
        subtotal: q.subtotal, discount: q.discount, shippingFee: q.shippingFee, codFee: q.codFee, tax: q.tax, total: q.total, couponCode: q.couponCode, pointsUsed,
        address: js(d.address), deliveryOption: q.deliveryLabel || d.deliveryLabel || (typeof d.delivery === "string" ? ({ std: "Standard", exp: "Express", sch: "Scheduled" } as const)[d.delivery] : "Standard"),
        items: { create: q.lines },
        events: { create: { status: "placed", note: "Order placed on the website" + (q.autoDiscount.rules.length ? " · automatic discounts: " + q.autoDiscount.rules.map(x => x.name + " ₹" + x.amount).join(", ") : ""), actor: "Customer" } },
      },
    });
    if (prepaid) await tx.transaction.create({ data: { orderId: o.id, ref: `sim_${Date.now().toString(36)}${o.id}`, gateway: "simulated", method: d.payment, amount: q.total, status: "pending", message: "Simulated payment (no gateway connected)" } });
    if (pointsUsed) await tx.loyaltyEntry.create({ data: { customerId: customer!.id, points: -pointsUsed, reason: "Redeemed on order", ref: number } });
    if (q.couponId) await tx.coupon.update({ where: { id: q.couponId }, data: { used: { increment: 1 } } });
    await tx.activityLog.create({ data: { staffName: "Storefront", action: "order.create", entity: "order", entityId: String(o.id), summary: `${number} placed on the website by ${customer!.name}` } });
    return o;
  });
  // simulated gateway: a prepaid payment succeeds straight away; the store can confirm it automatically
  if (prepaid) {
    await transition(order.id, "payment_verified", SYSTEM, { note: "Payment received (simulated)" });
    if (orderCfg.autoConfirmPrepaid) await transition(order.id, "confirmed", SYSTEM, { note: "Confirmed automatically (prepaid)" });
  }
  await notifyAdmins(`New order ${number}`, `${customer.name} · ₹${q.total.toLocaleString("en-IN")} · ${prepaid ? "Paid" : "Cash on delivery"}`, `/orders/${order.id}`);
  res.status(201).json(await publicOrder(order.id));
}));

async function findOrder(number: string, emailIn: unknown) {
  const e = email.safeParse(emailIn);
  const o = e.success ? await prisma.order.findUnique({ where: { number }, include: { customer: true } }) : null;
  if (!o || o.customer?.email.toLowerCase() !== e.data) throw notFound("Order"); // same answer for "wrong email" and "no such order"
  return o;
}
async function publicOrder(id: number) {
  const o = await prisma.order.findUniqueOrThrow({ where: { id }, include: { events: { orderBy: { createdAt: "asc" } }, returns: { orderBy: { createdAt: "desc" } }, refunds: { orderBy: { createdAt: "desc" } }, shipments: { include: { courier: true } } } });
  const fwd = o.shipments.find(s => s.type === "forward");
  return {
    number: o.number, status: o.status, paymentStatus: o.paymentStatus, placedAt: o.placedAt.getTime(), cancelReason: o.cancelReason,
    subtotal: o.subtotal, discount: o.discount, shippingFee: o.shippingFee, codFee: o.codFee, tax: o.tax, total: o.total, pointsUsed: o.pointsUsed,
    events: o.events.map(e => ({ status: e.status, at: e.createdAt.getTime(), note: e.note })),
    returns: o.returns.map(x => ({ number: x.number, type: x.type, status: x.status, amount: x.amount, at: x.createdAt.getTime(), updatedAt: x.updatedAt.getTime(), note: x.decisionNote })),
    refunds: o.refunds.map(x => ({ number: x.number, amount: x.amount, status: x.status, at: x.createdAt.getTime() })),
    shipment: fwd ? { awb: fwd.awb, courier: fwd.courier?.name, status: fwd.status, trackingUrl: fwd.courier?.tracking?.replace("{awb}", fwd.awb) } : null,
  };
}

/* POST so the email travels in the body, not in URLs or server logs */
r.post("/orders/:number/lookup", ah(async (req, res) => {
  const o = await findOrder(String(req.params.number), req.body?.email);
  res.set("Cache-Control", "no-store");
  res.json(await publicOrder(o.id));
}));

r.post("/orders/:number/cancel", ah(async (req, res) => {
  const d = parse(z.object({ email, reason: z.string().trim().min(2).max(300) }), req.body);
  const o = await findOrder(String(req.params.number), d.email);
  if (!OPEN_FOR_CANCEL.includes(o.status)) throw new HttpError(409, "This order has already shipped, so it can't be cancelled. You can return it once it's delivered.");
  await transition(o.id, "cancelled", { name: "Customer" }, { reason: `Customer: ${d.reason}` });
  await notifyAdmins(`Order ${o.number} cancelled by customer`, d.reason, `/orders/${o.id}`);
  res.json(await publicOrder(o.id));
}));

r.post("/orders/:number/returns", ah(async (req, res) => {
  const d = parse(z.object({ email, type: z.enum(["return", "exchange"]), reason: z.string().trim().min(2).max(400), lines: z.array(z.number().int().min(0)).min(1).max(50), refundTo: z.enum(["original", "points", "bank"]).default("original"), swap: z.record(z.string(), z.unknown()).optional() }), req.body);
  const o = await findOrder(String(req.params.number), d.email);
  const full = await prisma.order.findUniqueOrThrow({ where: { id: o.id }, include: { items: { orderBy: { id: "asc" } }, returns: true, events: true } });
  if (!["delivered", "payment_reconciled"].includes(full.status)) throw new HttpError(409, "Returns and exchanges open once the order is delivered.");
  if (full.returns.some(x => !["rejected", "closed"].includes(x.status))) throw new HttpError(409, "A return or exchange is already in progress for this order.");
  const cfg = await getSetting("orders");
  const deliveredAt = full.events.filter(e => e.status === "delivered").at(-1)?.createdAt ?? full.updatedAt;
  const windowDays = d.type === "return" ? cfg.returnDays : cfg.exchangeDays;
  if (Date.now() - deliveredAt.getTime() > windowDays * 864e5) throw new HttpError(409, `The ${windowDays}-day ${d.type} window for this order has closed.`);
  const picked = [...new Set(d.lines)].map(i => full.items[i]).filter(Boolean);
  if (!picked.length) throw badRequest("Choose at least one item.");
  // items already returned on an earlier request can't be returned (and refunded) again
  const chosen = picked.filter(i => i.qty > i.returned).map(i => ({ ...i, qty: i.qty - i.returned }));
  if (!chosen.length) throw new HttpError(409, "These items have already been returned.");
  const itemsValue = chosen.reduce((a, i) => a + i.price * i.qty, 0);
  // each item carries its share of the order discount, by value
  const amount = d.type === "return" ? Math.max(0, Math.min(full.total, itemsValue - Math.round(full.subtotal ? full.discount * itemsValue / full.subtotal : 0))) : 0;
  const number = `RT${1001 + (await prisma.returnRequest.count())}`;
  const ret = await prisma.returnRequest.create({ data: { number, orderId: o.id, type: d.type, status: "requested", reason: d.reason, items: js(chosen.map(i => { const at = String(full.items.findIndex(x => x.id === i.id)); return { orderItemId: i.id, qty: i.qty, ...(d.swap?.[at] ? { swap: d.swap[at] } : {}) }; })), amount, refundTo: d.refundTo } });
  await prisma.orderEvent.create({ data: { orderId: o.id, status: full.status, note: `${d.type === "return" ? "Return" : "Exchange"} ${number} requested by customer`, actor: "Customer" } });
  await notifyAdmins(`${d.type === "return" ? "Return" : "Exchange"} requested · ${o.number}`, d.reason, `/returns/${ret.id}`);
  res.status(201).json(await publicOrder(o.id));
}));

/* ---------- reviews & support ---------- */
r.post("/reviews", ah(async (req, res) => {
  const d = parse(z.object({ productId: z.number().int().positive(), email, name: z.string().trim().min(1).max(80), rating: z.number().int().min(1).max(5), title: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(2000) }), req.body);
  const p = await prisma.product.findFirst({ where: { id: d.productId, status: "published" }, select: { id: true } });
  if (!p) throw notFound("Product");
  const customer = await prisma.customer.findUnique({ where: { email: d.email }, select: { id: true } });
  await prisma.review.create({ data: { productId: p.id, customerId: customer?.id, rating: d.rating, title: d.title, body: d.body, status: "pending" } });
  res.status(201).json({ ok: true, status: "pending" });
}));

const ticketOut = (t: { number: string; status: string; subject: string; topic: string; orderNumber: string | null; createdAt: Date; messages: { from: string; author: string; body: string; createdAt: Date; internal: boolean }[] }) => ({
  number: t.number, status: t.status, subject: t.subject, topic: t.topic, order: t.orderNumber, at: t.createdAt.getTime(),
  thread: t.messages.filter(m => !m.internal).map(m => ({ from: m.from === "customer" ? "you" : m.author, at: m.createdAt.getTime(), text: m.body })),
});
async function findTicket(number: string, emailIn: unknown) {
  const e = email.safeParse(emailIn);
  const t = e.success ? await prisma.ticket.findUnique({ where: { number }, include: { messages: { orderBy: { createdAt: "asc" } } } }) : null;
  if (!t || t.email.toLowerCase() !== e.data) throw notFound("Ticket");
  return t;
}
r.post("/tickets", ah(async (req, res) => {
  const d = parse(z.object({ email, name: z.string().trim().min(1).max(80), subject: z.string().trim().min(2).max(160), topic: z.string().trim().max(60).default("Other"), order: z.string().trim().max(30).nullish(), message: z.string().trim().min(2).max(4000) }), req.body);
  const customer = await prisma.customer.findUnique({ where: { email: d.email }, select: { id: true } });
  let n = 5001 + (await prisma.ticket.count());
  while (await prisma.ticket.findUnique({ where: { number: `TK${n}` }, select: { id: true } })) n++;
  const t = await prisma.ticket.create({ data: { number: `TK${n}`, customerId: customer?.id, email: d.email, name: d.name, topic: d.topic, subject: d.subject, orderNumber: d.order || null, kind: /refund|damag|wrong|complain/i.test(d.topic + d.subject) ? "complaint" : "query", messages: { create: { from: "customer", author: d.name, body: d.message } } }, include: { messages: true } });
  await notifyAdmins(`New ticket ${t.number}`, d.subject, `/support/tickets/${t.id}`);
  res.status(201).json(ticketOut(t));
}));
r.post("/tickets/:number/lookup", ah(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(ticketOut(await findTicket(String(req.params.number), req.body?.email))); }));
r.post("/tickets/:number/reply", ah(async (req, res) => {
  const d = parse(z.object({ email, text: z.string().trim().min(1).max(4000) }), req.body);
  const t = await findTicket(String(req.params.number), d.email);
  if (t.status === "closed") throw new HttpError(409, "This ticket is closed. Open a new one if you still need help.");
  await prisma.ticketMessage.create({ data: { ticketId: t.id, from: "customer", author: t.name, body: d.text } });
  await prisma.ticket.update({ where: { id: t.id }, data: { status: "open" } });
  res.json(ticketOut(await findTicket(t.number, d.email)));
}));
r.post("/tickets/:number/close", ah(async (req, res) => {
  const d = parse(z.object({ email }), req.body);
  const t = await findTicket(String(req.params.number), d.email);
  await prisma.ticket.update({ where: { id: t.id }, data: { status: "closed" } });
  res.json(ticketOut(await findTicket(t.number, d.email)));
}));

export default r;
