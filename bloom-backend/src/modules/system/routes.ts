import { Router } from "express";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, HttpError, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { crud } from "../../lib/crud.js";
import { getSetting, setSetting, SETTINGS_KEYS, type SettingsKey } from "../../lib/settings.js";
import { can, has } from "../../middleware/auth.js";

/* ===== settings ===== */
export const settings = Router();
const settingsModule = (k: string) => (["branding", "theme", "seo", "domain", "social"].includes(k) ? "storefront" : "settings");
settings.get("/", can("settings:view"), ah(async (_req, res) => res.json(Object.fromEntries(await Promise.all(SETTINGS_KEYS.map(async k => [k, await getSetting(k)]))))));
settings.get("/:key", ah(async (req, res) => {
  const key = req.params.key as SettingsKey; if (!SETTINGS_KEYS.includes(key)) throw notFound("Settings section");
  if (!has(req.staff!.permissions, `${settingsModule(key)}:view`)) throw new HttpError(403, "You don't have permission");
  res.json(await getSetting(key));
}));
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #E5487A");
const validators: Partial<Record<SettingsKey, z.ZodTypeAny>> = {
  general: z.object({ storeName: z.string().min(2), email: z.string().email(), phone: z.string().min(6), gstin: z.string().regex(/^[0-9A-Z]{15}$/, "GSTIN is 15 characters").or(z.literal("")), orderPrefix: z.string().regex(/^[A-Z]{1,4}$/, "1–4 capital letters") }).partial().passthrough(),
  branding: z.object({ primary: hex, secondary: hex, accent: hex, radius: z.number().int().min(0).max(32), logoUrl: z.string().url().or(z.literal("")), faviconUrl: z.string().url().or(z.literal("")) }).partial().passthrough(),
  checkout: z.object({ codMaxOrder: z.number().int().min(0), codFee: z.number().int().min(0), freeShippingAbove: z.number().int().min(0), standardFee: z.number().int().min(0), pointsPer100: z.number().int().min(0).max(50), maxPointsPct: z.number().int().min(0).max(100) }).partial().passthrough(),
  tax: z.object({ defaultRate: z.number().int().min(0).max(28) }).partial().passthrough(),
  orders: z.object({ returnDays: z.number().int().min(0).max(90), exchangeDays: z.number().int().min(0).max(90) }).partial().passthrough(),
  notifications: z.object({ adminEmail: z.string().email() }).partial().passthrough(),
  security: z.object({ sessionHours: z.number().int().min(1).max(72), passwordMinLength: z.number().int().min(8).max(64) }).partial().passthrough(),
  domain: z.object({ primary: z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, "Enter a domain like shop.example.com") }).partial().passthrough(),
};
settings.put("/:key", ah(async (req, res) => {
  const key = req.params.key as SettingsKey; if (!SETTINGS_KEYS.includes(key)) throw notFound("Settings section");
  if (!has(req.staff!.permissions, `${settingsModule(key)}:manage`)) throw new HttpError(403, "You don't have permission");
  const body = parse(validators[key] ?? z.record(z.string(), z.any()), req.body) as Record<string, unknown>;
  const allowed = Object.keys(await getSetting(key));
  const clean = Object.fromEntries(Object.entries(body).filter(([k]) => allowed.includes(k)));
  const saved = await setSetting(key, clean);
  await logActivity(req, "settings.update", "settings", key, `Updated ${key} settings`);
  res.json(saved);
}));

/* ===== integrations (secrets masked; nothing is actually connected) ===== */
export const integrations = Router();
const mask = (cfg: Record<string, string>) => Object.fromEntries(Object.entries(cfg).map(([k, v]) => [k, /secret|key|token|password/i.test(k) && v ? `••••${String(v).slice(-4)}` : v]));
integrations.get("/", can("integrations:view"), ah(async (_req, res) => res.json({ data: (await prisma.integration.findMany({ orderBy: [{ kind: "asc" }, { id: "asc" }] })).map(i => ({ ...i, config: mask(jp(i.config, {})) })) })));
integrations.patch("/:id", can("integrations:manage"), ah(async (req, res) => {
  const d = parse(z.object({ enabled: z.boolean().optional(), config: z.record(z.string(), z.string()).optional() }), req.body);
  const cur = await prisma.integration.findUnique({ where: { id: idParam(req) } }); if (!cur) throw notFound("Integration");
  const prev = jp<Record<string, string>>(cur.config, {});
  const next = { ...prev, ...Object.fromEntries(Object.entries(d.config ?? {}).filter(([, v]) => !v.startsWith("••••"))) };
  const configured = Object.values(next).some(Boolean);
  const u = await prisma.integration.update({ where: { id: cur.id }, data: { enabled: d.enabled ?? cur.enabled, config: js(next), status: (d.enabled ?? cur.enabled) && configured ? "test_mode" : "not_connected" } });
  await logActivity(req, "integration.update", "integration", u.id, `Updated ${u.name} integration`);
  res.json({ ...u, config: mask(next) });
}));
integrations.post("/:id/test", can("integrations:manage"), ah(async (req, res) => {
  const i = await prisma.integration.findUnique({ where: { id: idParam(req) } }); if (!i) throw notFound("Integration");
  res.json({ ok: false, message: `${i.name} isn't connected in this demo. Settings are saved, but no request was made to ${i.name}.` });
}));

/* ===== API keys: the full key is shown once at creation; only a hash is stored ===== */
export const apiKeys = Router();
apiKeys.get("/", can("integrations:view"), ah(async (_req, res) => res.json({ data: (await prisma.apiKey.findMany({ orderBy: { createdAt: "desc" } })).map(k => ({ ...k, keyHash: undefined, scopes: jp(k.scopes, []) })) })));
apiKeys.post("/", can("integrations:manage"), ah(async (req, res) => {
  const d = parse(z.object({ name: z.string().trim().min(2), scopes: z.array(z.enum(["orders:read", "orders:write", "products:read", "products:write", "customers:read", "inventory:read", "inventory:write"])).min(1, "Pick at least one scope") }), req.body);
  const raw = `bl_test_${crypto.randomBytes(24).toString("hex")}`;
  const k = await prisma.apiKey.create({ data: { name: d.name, prefix: raw.slice(0, 12), keyHash: crypto.createHash("sha256").update(raw).digest("hex"), scopes: js(d.scopes) } });
  await logActivity(req, "apikey.create", "api-key", k.id, `Created API key ${d.name}`);
  res.status(201).json({ id: k.id, name: k.name, prefix: k.prefix, key: raw, notice: "Copy this key now. It won't be shown again." });
}));
apiKeys.post("/:id/revoke", can("integrations:manage"), ah(async (req, res) => {
  const k = await prisma.apiKey.update({ where: { id: idParam(req) }, data: { revoked: true } });
  await logActivity(req, "apikey.revoke", "api-key", k.id, `Revoked API key ${k.name}`); res.json({ ok: true });
}));

export const webhooks = Router();
webhooks.use(crud({
  model: "webhook", module: "integrations", entity: "webhook", search: ["url"], sortable: ["createdAt"], defaultSort: "createdAt",
  schema: z.object({ url: z.string().url().refine(u => u.startsWith("https://"), "Webhooks must use https://"), events: z.array(z.string()).min(1, "Pick at least one event"), active: z.boolean().default(true) }),
  toDb: d => ({ ...d, events: d.events ? js(d.events) : undefined, ...(d.url ? { secret: `whsec_${crypto.randomBytes(12).toString("hex")}` } : {}) }),
  fromDb: w => ({ ...w, events: jp(w.events, []), deliveries: jp(w.deliveries, []), secret: `${w.secret.slice(0, 8)}••••` }),
}));
webhooks.post("/:id/test", can("integrations:manage"), ah(async (req, res) => {
  const w = await prisma.webhook.findUnique({ where: { id: idParam(req) } }); if (!w) throw notFound("Webhook");
  const log = jp<object[]>(w.deliveries, []); const entry = { at: new Date(), event: "ping", status: "simulated", note: "Not sent: outbound webhooks are disabled in this demo" };
  await prisma.webhook.update({ where: { id: w.id }, data: { deliveries: js([entry, ...log].slice(0, 20)) } });
  res.json(entry);
}));

/* ===== notifications ===== */
export const notifications = Router();
notifications.get("/", ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt"], "createdAt"); const where = lq.status === "unread" ? { read: false } : {};
  const [rows, total, unread] = await Promise.all([prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: lq.skip, take: lq.pageSize }), prisma.notification.count({ where }), prisma.notification.count({ where: { read: false } })]);
  res.json({ ...paged(rows, total, lq), unread });
}));
notifications.post("/read", ah(async (req, res) => {
  const ids = (req.body?.ids as number[] | undefined)?.filter(Number.isInteger);
  await prisma.notification.updateMany({ where: ids?.length ? { id: { in: ids } } : {}, data: { read: true } }); res.json({ ok: true });
}));

/* ===== global search (Ctrl+K) ===== */
export const search = Router();
search.get("/", ah(async (req, res) => {
  const q = String(req.query.q ?? "").trim(); const p = req.staff!.permissions;
  if (q.length < 2) return res.json({ results: [] });
  const [orders, products, customers, tickets] = await Promise.all([
    has(p, "orders:view") ? prisma.order.findMany({ where: { OR: [{ number: { contains: q } }, { customer: { name: { contains: q } } }] }, take: 5, include: { customer: true }, orderBy: { placedAt: "desc" } }) : [],
    has(p, "products:view") ? prisma.product.findMany({ where: { OR: [{ name: { contains: q } }, { variants: { some: { sku: { contains: q } } } }] }, take: 5 }) : [],
    has(p, "customers:view") ? prisma.customer.findMany({ where: { OR: [{ name: { contains: q } }, { email: { contains: q } }, { phone: { contains: q } }] }, take: 5 }) : [],
    has(p, "support:view") ? prisma.ticket.findMany({ where: { OR: [{ number: { contains: q } }, { subject: { contains: q } }] }, take: 3 }) : [],
  ]);
  res.json({ results: [
    ...orders.map(o => ({ type: "Order", title: o.number, subtitle: `${o.customer?.name ?? "Guest"} · ₹${o.total.toLocaleString("en-IN")}`, href: `/orders/${o.id}` })),
    ...products.map(x => ({ type: "Product", title: x.name, subtitle: x.status, href: `/products/${x.id}` })),
    ...customers.map(c => ({ type: "Customer", title: c.name, subtitle: c.email, href: `/customers/${c.id}` })),
    ...tickets.map(t => ({ type: "Ticket", title: `${t.number} · ${t.subject}`, subtitle: t.status, href: `/support/tickets/${t.id}` })),
  ] });
}));

/* ===== uploads: images saved to /uploads and served statically ===== */
export const uploads = Router();
const dir = path.resolve("uploads"); fs.mkdirSync(dir, { recursive: true });
/* The saved extension comes from the image type, never from the uploaded file name, and the file's first bytes
   must really be that image type. Otherwise "evil.html" sent as image/png would be served back as a web page. */
const EXT: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/jpg": ".jpg", "image/webp": ".webp", "image/gif": ".gif" };
const looksLike = (b: Buffer, mime: string) =>
  mime === "image/png" ? b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  : mime === "image/jpeg" || mime === "image/jpg" ? b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  : mime === "image/gif" ? b.subarray(0, 4).toString("latin1") === "GIF8"
  : mime === "image/webp" ? b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP"
  : false;
const BAD_IMAGE = "Only PNG, JPG, WebP or GIF images up to 5 MB";
const upload = multer({
  storage: multer.diskStorage({ destination: dir, filename: (_r, f, cb) => cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}${EXT[f.mimetype] ?? ".bin"}`) }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_r, f, cb) => (EXT[f.mimetype] ? cb(null, true) : cb(badRequest(BAD_IMAGE))),
});
uploads.post("/", upload.single("file"), ah(async (req, res) => {
  if (!req.file) throw badRequest("Choose an image to upload");
  const head = Buffer.alloc(12); const fd = fs.openSync(req.file.path, "r"); fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd);
  if (!looksLike(head, req.file.mimetype)) { fs.unlinkSync(req.file.path); throw badRequest(BAD_IMAGE); }
  res.status(201).json({ url: `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`, name: req.file.originalname, size: req.file.size });
}));
