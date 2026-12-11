import { Router } from "express";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, HttpError, parse } from "../../lib/http.js";
import { jp } from "../../lib/json.js";
import { verifyTotp } from "../../lib/totp.js";
import { JWT_SECRET, requireAuth, signAccess } from "../../middleware/auth.js";

const r = Router();
const REFRESH_DAYS = 7;
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/api/auth", maxAge: REFRESH_DAYS * 864e5 };
const hash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

/* Failed sign-ins per email (password or 2FA code): 8 in 15 minutes, then wait. In memory; fine for one server. */
const LOCK_MS = 15 * 60e3, LOCK_AFTER = 8;
const fails = new Map<string, { n: number; at: number }>();
const locked = (key: string) => { const f = fails.get(key); return !!f && Date.now() - f.at < LOCK_MS && f.n >= LOCK_AFTER; };
const failed = (key: string) => { const f = fails.get(key); fails.set(key, !f || Date.now() - f.at > LOCK_MS ? { n: 1, at: Date.now() } : { n: f.n + 1, at: f.at }); };
const TOO_MANY = "Too many sign-in attempts. Wait 15 minutes, or ask an owner to reset your password.";
/* Request bodies, exported so the API docs (lib/openapi.ts) show exactly the rules the routes check. */
export const bodies = {
  login: z.object({ email: z.string().email(), password: z.string().min(1) }),
  twoFactor: z.object({ challenge: z.string(), code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") }),
  password: z.object({ current: z.string(), next: z.string().min(10, "Use at least 10 characters").regex(/\d/, "Include a number") }),
};

async function issue(res: import("express").Response, staffId: number) {
  const raw = crypto.randomBytes(32).toString("hex");
  await prisma.refreshToken.create({ data: { staffId, tokenHash: hash(raw), expiresAt: new Date(Date.now() + REFRESH_DAYS * 864e5) } });
  res.cookie("bloom_rt", raw, cookieOpts);
  return signAccess(staffId);
}
const me = async (id: number) => {
  const s = await prisma.staffUser.findUniqueOrThrow({ where: { id }, include: { role: true } });
  return { id: s.id, name: s.name, email: s.email, role: s.role.name, permissions: jp<string[]>(s.role.permissions, []), twoFactor: s.twoFactor };
};

r.post("/login", ah(async (req, res) => {
  const { email, password } = parse(bodies.login, req.body);
  if (locked(email.toLowerCase())) throw new HttpError(429, TOO_MANY);
  const s = await prisma.staffUser.findUnique({ where: { email: email.toLowerCase() } });
  const ok = !!s && s.active && await bcrypt.compare(password, s.passwordHash);
  await prisma.loginHistory.create({ data: { staffId: s?.id, email, success: ok && !s?.twoFactor, ip: req.ip, userAgent: String(req.headers["user-agent"] || "").slice(0, 200) } });
  if (!ok) { failed(email.toLowerCase()); throw new HttpError(401, "Email or password is incorrect"); }
  if (s!.twoFactor) {
    const challenge = jwt.sign({ sub: s!.id, typ: "2fa" }, JWT_SECRET(), { expiresIn: "5m" });
    return res.json({ twoFactorRequired: true, challenge });
  }
  fails.delete(s!.email);
  await prisma.staffUser.update({ where: { id: s!.id }, data: { lastLoginAt: new Date() } });
  res.json({ accessToken: await issue(res, s!.id), user: await me(s!.id) });
}));

r.post("/2fa", ah(async (req, res) => {
  const { challenge, code } = parse(bodies.twoFactor, req.body);
  let p: jwt.JwtPayload; try { p = jwt.verify(challenge, JWT_SECRET()) as jwt.JwtPayload; } catch { throw new HttpError(401, "Code expired. Sign in again."); }
  if (p.typ !== "2fa") throw new HttpError(401, "Invalid challenge");
  const s = await prisma.staffUser.findUniqueOrThrow({ where: { id: Number(p.sub) } });
  if (locked(s.email)) throw new HttpError(429, TOO_MANY);
  const ok = !!s.twoFactorSecret && verifyTotp(s.twoFactorSecret, code);
  await prisma.loginHistory.create({ data: { staffId: s.id, email: s.email, success: ok, ip: req.ip, userAgent: String(req.headers["user-agent"] || "").slice(0, 200) } });
  if (!ok) { failed(s.email); throw new HttpError(401, "That code is not valid"); }
  fails.delete(s.email);
  await prisma.staffUser.update({ where: { id: s.id }, data: { lastLoginAt: new Date() } });
  res.json({ accessToken: await issue(res, s.id), user: await me(s.id) });
}));

r.post("/refresh", ah(async (req, res) => {
  const raw = req.cookies?.bloom_rt;
  if (!raw) throw new HttpError(401, "No session");
  const t = await prisma.refreshToken.findUnique({ where: { tokenHash: hash(raw) } });
  if (!t || t.revoked || t.expiresAt < new Date()) throw new HttpError(401, "Session expired");
  await prisma.refreshToken.update({ where: { id: t.id }, data: { revoked: true } }); // rotate
  const s = await prisma.staffUser.findUnique({ where: { id: t.staffId } });
  if (!s?.active) throw new HttpError(401, "Account disabled");
  res.json({ accessToken: await issue(res, t.staffId), user: await me(t.staffId) });
}));

r.post("/logout", ah(async (req, res) => {
  const raw = req.cookies?.bloom_rt;
  if (raw) await prisma.refreshToken.updateMany({ where: { tokenHash: hash(raw) }, data: { revoked: true } });
  res.clearCookie("bloom_rt", { path: "/api/auth" });
  res.json({ ok: true });
}));

r.get("/me", requireAuth, ah(async (req, res) => res.json(await me(req.staff!.id))));

r.post("/password", requireAuth, ah(async (req, res) => {
  const { current, next } = parse(bodies.password, req.body);
  const s = await prisma.staffUser.findUniqueOrThrow({ where: { id: req.staff!.id } });
  if (!(await bcrypt.compare(current, s.passwordHash))) throw new HttpError(400, "Current password is incorrect");
  await prisma.staffUser.update({ where: { id: s.id }, data: { passwordHash: await bcrypt.hash(next, 10) } });
  // sign out every other device; this browser keeps its own session
  const own = req.cookies?.bloom_rt ? hash(req.cookies.bloom_rt) : "";
  await prisma.refreshToken.updateMany({ where: { staffId: s.id, revoked: false, NOT: { tokenHash: own } }, data: { revoked: true } });
  res.json({ ok: true });
}));

export default r;
