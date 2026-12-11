import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { crud } from "../../lib/crud.js";
import { can } from "../../middleware/auth.js";

const dates = { startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional() };
const dateCheck = (d: any) => { if (d.startsAt && d.endsAt && +new Date(d.endsAt) <= +new Date(d.startsAt)) throw badRequest("End date must be after the start date", [{ path: "endsAt", message: "Must be after start" }]); return d; };
const liveState = (x: any) => !x.active ? "paused" : x.endsAt && +new Date(x.endsAt) < Date.now() ? "expired" : x.startsAt && +new Date(x.startsAt) > Date.now() ? "scheduled" : "live";

export const coupons = crud({
  model: "coupon", module: "marketing", entity: "coupon", search: ["code", "title"], sortable: ["createdAt", "used", "code", "endsAt"], defaultSort: "createdAt",
  schema: z.object({ code: z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z0-9]{4,16}$/, "4–16 letters or numbers")), title: z.string().trim().min(3), type: z.enum(["pct", "flat", "ship"]), value: z.number().int().min(0), minOrder: z.number().int().min(0).default(0), maxDiscount: z.number().int().positive().nullable().optional(), usageLimit: z.number().int().positive().nullable().optional(), perCustomer: z.number().int().positive().default(1), active: z.boolean().default(true), ...dates }),
  toDb: d => { if (d.type === "pct" && (d.value < 1 || d.value > 90)) throw badRequest("Percent discounts must be 1–90", [{ path: "value", message: "1–90%" }]); return dateCheck(d); },
  fromDb: c => ({ ...c, state: liveState(c) }),
});
export const discountRules = crud({
  model: "discountRule", module: "marketing", entity: "discount rule", search: ["name", "target"], sortable: ["id", "name"],
  schema: z.object({ name: z.string().trim().min(3), kind: z.enum(["category", "brand", "cart-value", "bogo", "group"]), target: z.string().default(""), type: z.enum(["pct", "flat"]), value: z.number().int().positive(), active: z.boolean().default(true), ...dates }),
  toDb: dateCheck, fromDb: c => ({ ...c, state: liveState(c) }),
});
export const flashSales = crud({
  model: "flashSale", module: "marketing", entity: "flash sale", search: ["name"], sortable: ["startsAt", "id"], defaultSort: "startsAt",
  schema: z.object({ name: z.string().trim().min(3), discount: z.number().int().min(1).max(90), productIds: z.array(z.number().int()).min(1, "Pick at least one product"), startsAt: z.coerce.date(), endsAt: z.coerce.date(), active: z.boolean().default(true) }),
  toDb: d => dateCheck({ ...d, productIds: d.productIds ? js(d.productIds) : undefined }), fromDb: f => ({ ...f, productIds: jp(f.productIds, []), state: liveState(f) }),
});

/* campaigns: "send" is simulated. Nothing leaves the server; we estimate audience and record stats. */
export const campaigns = Router();
const audienceSize = async (a: string) => {
  if (a === "all") return prisma.customer.count({ where: { marketing: true, blocked: false } });
  if (a.startsWith("group:")) return prisma.customer.count({ where: { marketing: true, blocked: false, group: { name: a.slice(6) } } });
  if (a === "abandoned-cart") return prisma.abandonedCart.count({ where: { recovered: false } });
  if (a === "inactive") return prisma.customer.count({ where: { marketing: true, lastSeen: { lt: new Date(Date.now() - 60 * 864e5) } } });
  return 0;
};
campaigns.use(crud({
  model: "campaign", module: "marketing", entity: "campaign", search: ["name", "message"], sortable: ["createdAt", "sentAt"], defaultSort: "createdAt",
  filters: req => ({ ...(req.query.channel ? { channel: String(req.query.channel) } : {}), ...(req.query.status ? { status: String(req.query.status) } : {}) }),
  schema: z.object({ name: z.string().trim().min(3), channel: z.enum(["email", "sms", "whatsapp"]), audience: z.string().regex(/^(all|abandoned-cart|inactive|group:.+)$/, "Pick an audience"), subject: z.string().optional().nullable(), message: z.string().trim().min(10, "Write at least 10 characters").max(1000), scheduledAt: z.coerce.date().nullable().optional() }),
  toDb: d => { if (d.channel === "sms" && d.message && d.message.length > 320) throw badRequest("SMS messages must be 320 characters or fewer", [{ path: "message", message: "Max 320 for SMS" }]); return { ...d, status: d.scheduledAt ? "scheduled" : undefined }; },
  fromDb: c => ({ ...c, stats: jp(c.stats, {}) }),
}));
campaigns.get("/:id/audience", can("marketing:view"), ah(async (req, res) => { const c = await prisma.campaign.findUnique({ where: { id: idParam(req) } }); if (!c) throw notFound("Campaign"); res.json({ size: await audienceSize(c.audience) }); }));
campaigns.post("/:id/send", can("marketing:manage"), ah(async (req, res) => {
  const c = await prisma.campaign.findUnique({ where: { id: idParam(req) } }); if (!c) throw notFound("Campaign");
  if (c.status === "sent") throw badRequest("This campaign was already sent");
  const sent = await audienceSize(c.audience);
  const stats = { sent, delivered: Math.round(sent * 0.97), simulated: true };
  const u = await prisma.campaign.update({ where: { id: c.id }, data: { status: "sent", sentAt: new Date(), stats: js(stats) } });
  await logActivity(req, "campaign.send", "campaign", c.id, `Sent ${c.channel} campaign "${c.name}" to ${sent} (simulated: no provider connected)`);
  res.json({ ...u, stats, notice: `Simulated: ${c.channel.toUpperCase()} provider not connected, so nothing was actually sent.` });
}));

/* loyalty, referrals, abandoned carts */
export const loyalty = Router();
loyalty.get("/", can("marketing:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "points"], "createdAt"); const where: any = {};
  if (lq.q) where.OR = [{ reason: { contains: lq.q } }, { ref: { contains: lq.q } }, { customer: { name: { contains: lq.q } } }];
  if (req.query.customerId) where.customerId = Number(req.query.customerId);
  const [rows, total, agg] = await Promise.all([prisma.loyaltyEntry.findMany({ where, include: { customer: { select: { id: true, name: true } } }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.loyaltyEntry.count({ where }), prisma.loyaltyEntry.aggregate({ _sum: { points: true } })]);
  const issued = await prisma.loyaltyEntry.aggregate({ where: { points: { gt: 0 } }, _sum: { points: true } });
  res.json({ ...paged(rows, total, lq), summary: { outstanding: agg._sum.points ?? 0, issued: issued._sum.points ?? 0, redeemed: (issued._sum.points ?? 0) - (agg._sum.points ?? 0) } });
}));
export const referrals = crud({ model: "referral", module: "marketing", entity: "referral", search: ["refereeEmail"], sortable: ["createdAt"], defaultSort: "createdAt", filters: req => (req.query.status ? { status: String(req.query.status) } : {}), schema: z.object({ referrerId: z.number().int(), refereeEmail: z.string().email(), status: z.enum(["invited", "joined", "ordered", "rewarded"]), reward: z.number().int().min(0).default(100) }) });
export const abandoned = Router();
abandoned.get("/", can("marketing:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt", "value"], "createdAt"); const where: any = {};
  if (lq.status) where.recovered = lq.status === "recovered";
  if (lq.q) where.email = { contains: lq.q };
  const [rows, total, all] = await Promise.all([prisma.abandonedCart.findMany({ where, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.abandonedCart.count({ where }), prisma.abandonedCart.findMany({ select: { value: true, recovered: true } })]);
  res.json({ ...paged(rows.map(a => ({ ...a, items: jp(a.items, []) })), total, lq), summary: { carts: all.length, value: all.reduce((s, a) => s + a.value, 0), recovered: all.filter(a => a.recovered).length, recoveredValue: all.filter(a => a.recovered).reduce((s, a) => s + a.value, 0) } });
}));
abandoned.post("/:id/remind", can("marketing:manage"), ah(async (req, res) => {
  const a = await prisma.abandonedCart.update({ where: { id: idParam(req) }, data: { remindedAt: new Date() } });
  await logActivity(req, "cart.remind", "abandoned-cart", a.id, `Sent reminder to ${a.email} (simulated)`);
  res.json({ ...a, notice: "Simulated: email provider not connected, so no reminder was actually sent." });
}));
