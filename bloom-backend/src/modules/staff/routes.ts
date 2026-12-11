import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, HttpError, idParam, listQuery, notFound, paged, parse } from "../../lib/http.js";
import { jp, js } from "../../lib/json.js";
import { logActivity } from "../../lib/activity.js";
import { newSecret, otpauthUrl, verifyTotp } from "../../lib/totp.js";
import { MODULES, PERMISSIONS } from "../../lib/constants.js";
import { can } from "../../middleware/auth.js";

const r = Router();
const pub = (s: any) => ({ id: s.id, name: s.name, email: s.email, roleId: s.roleId, role: s.role?.name, active: s.active, twoFactor: s.twoFactor, lastLoginAt: s.lastLoginAt, createdAt: s.createdAt });

/* ----- permissions catalogue ----- */
r.get("/permissions", can("staff:view"), (_req, res) => res.json({ modules: MODULES.map(([key, label]) => ({ key, label })), permissions: PERMISSIONS }));

/* ----- roles ----- */
const roleSchema = z.object({ name: z.string().trim().min(2), description: z.string().optional().nullable(), permissions: z.array(z.string()).refine(p => p.every(x => x === "*" || PERMISSIONS.includes(x)), "Unknown permission") });
r.get("/roles", can("staff:view"), ah(async (_req, res) => {
  const roles = await prisma.role.findMany({ include: { _count: { select: { staff: true } } }, orderBy: { id: "asc" } });
  res.json({ data: roles.map(x => ({ ...x, permissions: jp(x.permissions, []), staffCount: x._count.staff })) });
}));
r.post("/roles", can("staff:manage"), ah(async (req, res) => {
  const d = parse(roleSchema, req.body);
  const role = await prisma.role.create({ data: { ...d, permissions: js(d.permissions) } });
  await logActivity(req, "role.create", "role", role.id, `Created role ${role.name}`);
  res.status(201).json({ ...role, permissions: d.permissions });
}));
r.patch("/roles/:id", can("staff:manage"), ah(async (req, res) => {
  const id = idParam(req); const d = parse(roleSchema.partial(), req.body);
  const cur = await prisma.role.findUnique({ where: { id } }); if (!cur) throw notFound("Role");
  if (cur.system && d.permissions) throw badRequest("The Owner role always has full access");
  const role = await prisma.role.update({ where: { id }, data: { ...d, permissions: d.permissions ? js(d.permissions) : undefined } });
  await logActivity(req, "role.update", "role", id, `Updated role ${role.name}`);
  res.json({ ...role, permissions: jp(role.permissions, []) });
}));
r.delete("/roles/:id", can("staff:manage"), ah(async (req, res) => {
  const id = idParam(req);
  const role = await prisma.role.findUnique({ where: { id }, include: { _count: { select: { staff: true } } } }); if (!role) throw notFound("Role");
  if (role.system) throw badRequest("System roles can't be deleted");
  if (role._count.staff) throw new HttpError(409, `Move the ${role._count.staff} staff member(s) using this role first`);
  await prisma.role.delete({ where: { id } });
  await logActivity(req, "role.delete", "role", id, `Deleted role ${role.name}`);
  res.json({ ok: true });
}));

/* ----- staff users ----- */
const staffSchema = z.object({ name: z.string().trim().min(2), email: z.string().email(), roleId: z.number().int(), active: z.boolean().optional(), password: z.string().min(10, "Use at least 10 characters").regex(/\d/, "Include a number").optional() });
r.get("/users", can("staff:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["name", "email", "createdAt", "lastLoginAt"], "createdAt");
  const where: any = {};
  if (lq.q) where.OR = [{ name: { contains: lq.q } }, { email: { contains: lq.q } }];
  if (lq.status) where.active = lq.status === "active";
  if (req.query.roleId) where.roleId = Number(req.query.roleId);
  const [rows, total] = await Promise.all([prisma.staffUser.findMany({ where, include: { role: true }, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.staffUser.count({ where })]);
  res.json(paged(rows.map(pub), total, lq));
}));
r.get("/users/:id", can("staff:view"), ah(async (req, res) => {
  const s = await prisma.staffUser.findUnique({ where: { id: idParam(req) }, include: { role: true } }); if (!s) throw notFound("Staff member");
  const [activity, logins] = await Promise.all([
    prisma.activityLog.findMany({ where: { staffId: s.id }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.loginHistory.findMany({ where: { staffId: s.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  res.json({ ...pub(s), activity, logins });
}));
r.post("/users", can("staff:manage"), ah(async (req, res) => {
  const d = parse(staffSchema.required({ password: true }), req.body);
  const s = await prisma.staffUser.create({ data: { name: d.name, email: d.email.toLowerCase(), roleId: d.roleId, active: d.active ?? true, passwordHash: await bcrypt.hash(d.password, 10) }, include: { role: true } });
  await logActivity(req, "staff.create", "staff", s.id, `Added staff ${s.name} (${s.role.name})`);
  res.status(201).json(pub(s));
}));
r.patch("/users/:id", can("staff:manage"), ah(async (req, res) => {
  const id = idParam(req); const d = parse(staffSchema.partial(), req.body);
  if (id === req.staff!.id && (d.active === false || d.roleId)) throw badRequest("You can't disable yourself or change your own role");
  const s = await prisma.staffUser.update({ where: { id }, data: { name: d.name, email: d.email?.toLowerCase(), roleId: d.roleId, active: d.active, ...(d.password ? { passwordHash: await bcrypt.hash(d.password, 10) } : {}) }, include: { role: true } });
  if (d.password || d.active === false) await prisma.refreshToken.updateMany({ where: { staffId: id, revoked: false }, data: { revoked: true } }); // sign them out everywhere
  await logActivity(req, "staff.update", "staff", id, `Updated staff ${s.name}`);
  res.json(pub(s));
}));
r.delete("/users/:id", can("staff:manage"), ah(async (req, res) => {
  const id = idParam(req); if (id === req.staff!.id) throw badRequest("You can't delete your own account");
  const s = await prisma.staffUser.findUnique({ where: { id }, include: { role: true } }); if (!s) throw notFound("Staff member");
  if (s.role.system && (await prisma.staffUser.count({ where: { role: { system: true } } })) <= 1) throw badRequest("Keep at least one owner");
  await prisma.refreshToken.deleteMany({ where: { staffId: id } });
  await prisma.staffUser.delete({ where: { id } });
  await logActivity(req, "staff.delete", "staff", id, `Removed staff ${s.name}`);
  res.json({ ok: true });
}));

/* ----- activity & logins ----- */
r.get("/activity", can("staff:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt"], "createdAt"); const where: any = {};
  if (lq.q) where.OR = [{ summary: { contains: lq.q } }, { staffName: { contains: lq.q } }, { action: { contains: lq.q } }];
  if (req.query.entity) where.entity = String(req.query.entity);
  if (req.query.staffId) where.staffId = Number(req.query.staffId);
  const [rows, total] = await Promise.all([prisma.activityLog.findMany({ where, orderBy: { createdAt: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.activityLog.count({ where })]);
  res.json(paged(rows, total, lq));
}));
r.get("/logins", can("staff:view"), ah(async (req, res) => {
  const lq = listQuery(req, ["createdAt"], "createdAt"); const where: any = {};
  if (lq.q) where.email = { contains: lq.q };
  if (lq.status) where.success = lq.status === "success";
  const [rows, total] = await Promise.all([prisma.loginHistory.findMany({ where, orderBy: { createdAt: lq.dir }, skip: lq.skip, take: lq.pageSize }), prisma.loginHistory.count({ where })]);
  res.json(paged(rows, total, lq));
}));

/* ----- my two-factor setup (any signed-in staff) ----- */
r.post("/me/2fa/setup", ah(async (req, res) => {
  const cur = await prisma.staffUser.findUniqueOrThrow({ where: { id: req.staff!.id } });
  if (cur.twoFactor) throw badRequest("Two-step sign-in is already on. Turn it off with a code first."); // a stolen session can't swap the secret
  const secret = newSecret();
  await prisma.staffUser.update({ where: { id: req.staff!.id }, data: { twoFactorSecret: secret, twoFactor: false } });
  res.json({ secret, otpauth: otpauthUrl(secret, req.staff!.email) });
}));
r.post("/me/2fa/enable", ah(async (req, res) => {
  const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") }), req.body);
  const s = await prisma.staffUser.findUniqueOrThrow({ where: { id: req.staff!.id } });
  if (!s.twoFactorSecret || !verifyTotp(s.twoFactorSecret, code)) throw badRequest("That code is not valid. Check the time on your phone and try again.");
  await prisma.staffUser.update({ where: { id: s.id }, data: { twoFactor: true } });
  await logActivity(req, "staff.2fa", "staff", s.id, "Turned on two-factor authentication");
  res.json({ ok: true });
}));
r.post("/me/2fa/disable", ah(async (req, res) => {
  const { code } = parse(z.object({ code: z.string() }), req.body);
  const s = await prisma.staffUser.findUniqueOrThrow({ where: { id: req.staff!.id } });
  if (!s.twoFactor || !s.twoFactorSecret || !verifyTotp(s.twoFactorSecret, code)) throw badRequest("That code is not valid");
  await prisma.staffUser.update({ where: { id: s.id }, data: { twoFactor: false, twoFactorSecret: null } });
  await logActivity(req, "staff.2fa", "staff", s.id, "Turned off two-factor authentication");
  res.json({ ok: true });
}));

export default r;
