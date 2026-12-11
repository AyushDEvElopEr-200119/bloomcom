/* Shop customer accounts (/api/store/account).
   - Sign-up and password reset are confirmed with a 6-digit email code. Only a hash of each code is stored,
     codes expire after 10 minutes and allow 5 tries.
   - Email is NOT connected yet: outside production the code is returned as `devCode` so the shop can show it,
     clearly labelled as a test. In production nothing is returned; connect an email provider first.
   - The session is a signed, httpOnly cookie on /api/store, valid for 30 days. Changing or resetting the password
     signs the account out everywhere (sessionVersion). */
import { Router, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, HttpError, notFound, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { getSetting } from "../../lib/settings.js";
import { JWT_SECRET } from "../../middleware/auth.js";

const COOKIE = "bloom_c";
const DAYS = 30;
const CODE_MIN = 10, CODE_TRIES = 5;
const SHOW_CODES = process.env.NODE_ENV !== "production"; // no email provider yet: show the code in test mode only
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/api/store", maxAge: DAYS * 864e5 };

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(120);
const password = z.string().min(8, "Use at least 8 characters.").max(200).regex(/\d/, "Add at least one number.");
const name = z.string().trim().min(2, "Enter your full name.").max(80);
const GENERIC_LOGIN = "That email and password don't match. If you've only ordered as a guest, create an account with the same email.";
/* Request bodies, exported so the API docs (lib/openapi.ts) show exactly the rules the routes check. */
export const bodies = {
  signup: z.object({ name, email, password }),
  verify: z.object({ email, purpose: z.enum(["signup", "reset", "email"]), code: z.string().trim().regex(/^\d{6}$/, "Enter all 6 digits.") }),
  login: z.object({ email, password: z.string().min(1, "Enter your password.").max(200) }),
  forgot: z.object({ email }),
  reset: z.object({ token: z.string().min(10).max(1000), password }),
  profile: z.object({ name: name.optional(), phone: z.string().trim().max(20).optional(), marketing: z.boolean().optional() }),
  password: z.object({ current: z.string().min(1).max(200), password }),
  address: z.object({ label: z.string().trim().max(20).default("Home"), name, phone: z.string().trim().min(6).max(20), line: z.string().trim().min(3).max(200), city: z.string().trim().min(2).max(60), state: z.string().trim().min(2).max(60), pin: z.string().trim().min(4).max(10), isDefault: z.boolean().optional() }),
};

type Session = { id: number; email: string };
const sign = (c: { id: number; sessionVersion: number }) => jwt.sign({ sub: c.id, typ: "customer", v: c.sessionVersion }, JWT_SECRET(), { expiresIn: `${DAYS}d` });
const startSession = (res: Response, c: { id: number; sessionVersion: number }) => res.cookie(COOKIE, sign(c), cookieOpts);
const endSession = (res: Response) => res.clearCookie(COOKIE, { ...cookieOpts, maxAge: undefined });

/* The signed-in customer, or null. Used by checkout too. */
export async function currentCustomer(req: Request): Promise<Session | null> {
  const t = req.cookies?.[COOKIE]; if (!t) return null;
  try {
    const p = jwt.verify(t, JWT_SECRET()) as jwt.JwtPayload;
    if (p.typ !== "customer") return null;
    const c = await prisma.customer.findUnique({ where: { id: Number(p.sub) }, select: { id: true, email: true, blocked: true, sessionVersion: true, passwordHash: true } });
    if (!c || c.blocked || !c.passwordHash || c.sessionVersion !== p.v) return null;
    return { id: c.id, email: c.email };
  } catch { return null; }
}
async function need(req: Request) { const s = await currentCustomer(req); if (!s) throw new HttpError(401, "Please sign in again."); return s; }

async function me(id: number) {
  const c = await prisma.customer.findUniqueOrThrow({ where: { id }, include: { group: { select: { name: true } } } });
  return { id: c.id, name: c.name, email: c.email, phone: c.phone ?? "", emailVerified: c.emailVerified, marketing: c.marketing, since: c.createdAt.getTime(), group: c.group?.name ?? null };
}

/* ---------- one-time codes ---------- */
const hashCode = (code: string) => crypto.createHash("sha256").update(code).digest("hex");
async function issueCode(mail: string, purpose: string, extra: { payload?: object; customerId?: number } = {}) {
  const code = String(crypto.randomInt(100000, 1000000));
  await prisma.customerCode.updateMany({ where: { email: mail, purpose, usedAt: null }, data: { usedAt: new Date() } }); // older codes stop working
  await prisma.customerCode.create({ data: { email: mail, purpose, codeHash: hashCode(code), payload: js(extra.payload ?? {}), customerId: extra.customerId, expiresAt: new Date(Date.now() + CODE_MIN * 60e3) } });
  return SHOW_CODES ? { sent: true, devCode: code } : { sent: true };
}
async function useCode(mail: string, purpose: string, code: string) {
  const c = await prisma.customerCode.findFirst({ where: { email: mail, purpose, usedAt: null }, orderBy: { id: "desc" } });
  if (!c || c.expiresAt < new Date() || c.attempts >= CODE_TRIES) throw badRequest("This code has expired. Send a new one.");
  if (hashCode(code) !== c.codeHash) {
    await prisma.customerCode.update({ where: { id: c.id }, data: { attempts: { increment: 1 } } });
    throw badRequest(c.attempts + 1 >= CODE_TRIES ? "Too many wrong tries. Send a new code." : "That code doesn't match. Check and try again.");
  }
  await prisma.customerCode.update({ where: { id: c.id }, data: { usedAt: new Date() } });
  return c;
}

/* Failed sign-ins per email: 8 in 15 minutes, then wait. (In memory; fine for one server.) */
const fails = new Map<string, { n: number; at: number }>();
const tooMany = (mail: string) => { const f = fails.get(mail); return !!f && Date.now() - f.at < 15 * 60e3 && f.n >= 8; };
const failed = (mail: string) => { const f = fails.get(mail); fails.set(mail, !f || Date.now() - f.at > 15 * 60e3 ? { n: 1, at: Date.now() } : { n: f.n + 1, at: f.at }); };

type PublicOrder = (id: number) => Promise<Record<string, unknown>>;

export function accountRoutes(publicOrder: PublicOrder) {
  const r = Router();
  r.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

  r.get("/me", ah(async (req, res) => { const s = await currentCustomer(req); res.json({ user: s ? await me(s.id) : null }); }));

  r.post("/signup", ah(async (req, res) => {
    const d = parse(bodies.signup, req.body);
    const c = await prisma.customer.findUnique({ where: { email: d.email } });
    if (c?.passwordHash) throw new HttpError(409, "There's already an account with this email. Sign in instead, or reset your password.");
    if (c?.blocked) throw new HttpError(403, "This email can't be used to create an account. Please contact support.");
    res.json(await issueCode(d.email, "signup", { payload: { name: d.name, hash: await bcrypt.hash(d.password, 10) } }));
  }));

  /* signup → signed in · reset → a 15-minute token for /reset · email → marks the signed-in email verified */
  r.post("/verify", ah(async (req, res) => {
    const d = parse(bodies.verify, req.body);
    if (d.purpose === "email") { const s = await need(req); if (s.email !== d.email) throw badRequest("Use the code sent to your account email."); }
    const code = await useCode(d.email, d.purpose, d.code);
    if (d.purpose === "signup") {
      const p = jp<{ name?: string; hash?: string }>(code.payload, {});
      if (!p.hash) throw badRequest("Start again to create your account.");
      const existing = await prisma.customer.findUnique({ where: { email: d.email } });
      if (existing?.passwordHash) throw new HttpError(409, "There's already an account with this email. Sign in instead.");
      const c = existing // someone who ordered as a guest keeps their orders and points
        ? await prisma.customer.update({ where: { id: existing.id }, data: { passwordHash: p.hash, emailVerified: true, lastSeen: new Date() } })
        : await prisma.customer.create({ data: { name: p.name || d.email.split("@")[0], email: d.email, passwordHash: p.hash, emailVerified: true, lastSeen: new Date() } });
      await prisma.activityLog.create({ data: { staffName: "Storefront", action: "customer.signup", entity: "customer", entityId: String(c.id), summary: `${c.name} created a shop account` } });
      startSession(res, c); return res.json({ user: await me(c.id) });
    }
    if (d.purpose === "reset") {
      const c = await prisma.customer.findUnique({ where: { email: d.email } });
      if (!c?.passwordHash) throw badRequest("This code has expired. Send a new one.");
      return res.json({ resetToken: jwt.sign({ sub: c.id, typ: "reset", v: c.sessionVersion }, JWT_SECRET(), { expiresIn: "15m" }) });
    }
    const c = await prisma.customer.update({ where: { email: d.email }, data: { emailVerified: true } });
    res.json({ user: await me(c.id) });
  }));

  r.post("/login", ah(async (req, res) => {
    const d = parse(bodies.login, req.body);
    if (tooMany(d.email)) throw new HttpError(429, "Too many tries. Wait 15 minutes or reset your password.");
    const c = await prisma.customer.findUnique({ where: { email: d.email } });
    const ok = !!c?.passwordHash && await bcrypt.compare(d.password, c.passwordHash);
    if (!ok || !c) { failed(d.email); throw new HttpError(401, GENERIC_LOGIN); }
    if (c.blocked) throw new HttpError(403, "This account is on hold. Please contact support.");
    fails.delete(d.email);
    await prisma.customer.update({ where: { id: c.id }, data: { lastSeen: new Date() } });
    startSession(res, c); res.json({ user: await me(c.id) });
  }));

  r.post("/logout", (_req, res) => { endSession(res); res.json({ ok: true }); });

  r.post("/forgot", ah(async (req, res) => {
    const d = parse(bodies.forgot, req.body);
    const c = await prisma.customer.findUnique({ where: { email: d.email }, select: { id: true, passwordHash: true, blocked: true } });
    // same answer whether or not the account exists
    if (!c?.passwordHash || c.blocked) return res.json({ sent: true });
    res.json(await issueCode(d.email, "reset", { customerId: c.id }));
  }));

  r.post("/reset", ah(async (req, res) => {
    const d = parse(bodies.reset, req.body);
    let p: jwt.JwtPayload;
    try { p = jwt.verify(d.token, JWT_SECRET()) as jwt.JwtPayload; } catch { throw badRequest("This reset link has expired. Start again."); }
    const c = p.typ === "reset" ? await prisma.customer.findUnique({ where: { id: Number(p.sub) } }) : null;
    if (!c || c.sessionVersion !== p.v) throw badRequest("This reset link has expired. Start again.");
    const u = await prisma.customer.update({ where: { id: c.id }, data: { passwordHash: await bcrypt.hash(d.password, 10), sessionVersion: { increment: 1 }, emailVerified: true } });
    fails.delete(c.email);
    startSession(res, u); res.json({ user: await me(u.id) });
  }));

  /* ---------- signed in ---------- */
  r.patch("/me", ah(async (req, res) => {
    const s = await need(req);
    const d = parse(bodies.profile, req.body);
    await prisma.customer.update({ where: { id: s.id }, data: d });
    res.json({ user: await me(s.id) });
  }));

  r.post("/password", ah(async (req, res) => {
    const s = await need(req);
    const d = parse(bodies.password, req.body);
    const c = await prisma.customer.findUniqueOrThrow({ where: { id: s.id } });
    if (!c.passwordHash || !(await bcrypt.compare(d.current, c.passwordHash))) throw badRequest("Your current password isn't right.");
    const u = await prisma.customer.update({ where: { id: s.id }, data: { passwordHash: await bcrypt.hash(d.password, 10), sessionVersion: { increment: 1 } } });
    startSession(res, u); res.json({ ok: true }); // other devices are signed out
  }));

  r.post("/email-code", ah(async (req, res) => { const s = await need(req); res.json(await issueCode(s.email, "email", { customerId: s.id })); }));

  /* addresses */
  const addr = bodies.address;
  const listAddr = (customerId: number) => prisma.address.findMany({ where: { customerId }, orderBy: [{ isDefault: "desc" }, { id: "asc" }] });
  const own = async (customerId: number, id: number) => { const a = await prisma.address.findFirst({ where: { id, customerId } }); if (!a) throw notFound("Address"); return a; };
  const makeDefault = (customerId: number, id: number) => prisma.$transaction([prisma.address.updateMany({ where: { customerId }, data: { isDefault: false } }), prisma.address.update({ where: { id }, data: { isDefault: true } })]);
  r.get("/addresses", ah(async (req, res) => { const s = await need(req); res.json(await listAddr(s.id)); }));
  r.post("/addresses", ah(async (req, res) => {
    const s = await need(req); const d = parse(addr, req.body);
    if ((await prisma.address.count({ where: { customerId: s.id } })) >= 20) throw badRequest("You can save up to 20 addresses.");
    const a = await prisma.address.create({ data: { ...d, isDefault: false, customerId: s.id } });
    if (d.isDefault || (await prisma.address.count({ where: { customerId: s.id } })) === 1) await makeDefault(s.id, a.id);
    res.status(201).json(await listAddr(s.id));
  }));
  r.put("/addresses/:id", ah(async (req, res) => {
    const s = await need(req); const a = await own(s.id, Number(req.params.id)); const d = parse(addr, req.body);
    await prisma.address.update({ where: { id: a.id }, data: { ...d, isDefault: a.isDefault } });
    if (d.isDefault) await makeDefault(s.id, a.id);
    res.json(await listAddr(s.id));
  }));
  r.post("/addresses/:id/default", ah(async (req, res) => { const s = await need(req); const a = await own(s.id, Number(req.params.id)); await makeDefault(s.id, a.id); res.json(await listAddr(s.id)); }));
  r.delete("/addresses/:id", ah(async (req, res) => {
    const s = await need(req); const a = await own(s.id, Number(req.params.id));
    await prisma.address.delete({ where: { id: a.id } });
    const rest = await listAddr(s.id);
    if (a.isDefault && rest.length) await makeDefault(s.id, rest[0].id);
    res.json(await listAddr(s.id));
  }));

  /* wishlist: product ids */
  r.get("/wishlist", ah(async (req, res) => { const s = await need(req); const c = await prisma.customer.findUniqueOrThrow({ where: { id: s.id }, select: { wishlist: true } }); res.json(jp<number[]>(c.wishlist, [])); }));
  r.put("/wishlist", ah(async (req, res) => {
    const s = await need(req); const ids = parse(z.array(z.number().int().positive()).max(200), req.body?.ids);
    await prisma.customer.update({ where: { id: s.id }, data: { wishlist: js([...new Set(ids)]) } });
    res.json([...new Set(ids)]);
  }));

  /* points */
  r.get("/points", ah(async (req, res) => {
    const s = await need(req);
    const [entries, cfg] = await Promise.all([prisma.loyaltyEntry.findMany({ where: { customerId: s.id }, orderBy: { createdAt: "desc" }, take: 100 }), getSetting("checkout")]);
    const balance = (await prisma.loyaltyEntry.aggregate({ where: { customerId: s.id }, _sum: { points: true } }))._sum.points ?? 0;
    res.json({ balance, enabled: cfg.pointsEnabled, per100: cfg.pointsPer100, maxPct: cfg.maxPointsPct, entries: entries.map(e => ({ id: e.id, points: e.points, reason: e.reason, ref: e.ref, at: e.createdAt.getTime() })) });
  }));

  /* orders, with what the shop needs to show them on any device */
  r.get("/orders", ah(async (req, res) => {
    const s = await need(req);
    const list = await prisma.order.findMany({ where: { customerId: s.id }, orderBy: { placedAt: "desc" }, take: 50, include: { items: { include: { variant: { select: { productId: true } } } } } });
    res.json(await Promise.all(list.map(async o => ({
      ...(await publicOrder(o.id)), paymentMethod: o.paymentMethod, deliveryOption: o.deliveryOption, pointsUsed: o.pointsUsed, couponCode: o.couponCode, address: jp(o.address, {}),
      items: o.items.map(i => ({ productId: i.variant?.productId ?? null, name: i.name, options: i.options, image: i.image, price: i.price, qty: i.qty })),
    }))));
  }));

  return r;
}

/* Points a signed-in customer can spend on an order (1 point = ₹1). */
export async function redeemable(customerId: number, wanted: number, payable: number) {
  const cfg = await getSetting("checkout");
  if (!cfg.pointsEnabled || wanted <= 0) return 0;
  const balance = (await prisma.loyaltyEntry.aggregate({ where: { customerId }, _sum: { points: true } }))._sum.points ?? 0;
  return Math.max(0, Math.min(wanted, balance, Math.floor(payable * (cfg.maxPointsPct ?? 50) / 100)));
}
