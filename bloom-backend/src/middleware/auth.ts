import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { HttpError } from "../lib/http.js";
import { prisma } from "../lib/prisma.js";
import { jp } from "../lib/json.js";

export const JWT_SECRET = () => { const s = process.env.JWT_SECRET; if (!s || s.length < 16) throw new Error("JWT_SECRET must be set (16+ chars)"); return s; };
export const signAccess = (staffId: number) => jwt.sign({ sub: staffId, typ: "access" }, JWT_SECRET(), { expiresIn: "15m" });

/* Verifies the Bearer access token and loads the staff member + permissions. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const h = req.headers.authorization || "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : "";
    if (!token) throw new HttpError(401, "Sign in required");
    let payload: jwt.JwtPayload;
    try { payload = jwt.verify(token, JWT_SECRET()) as jwt.JwtPayload; } catch { throw new HttpError(401, "Session expired"); }
    if (payload.typ !== "access") throw new HttpError(401, "Invalid token");
    const staff = await prisma.staffUser.findUnique({ where: { id: Number(payload.sub) }, include: { role: true } });
    if (!staff || !staff.active) throw new HttpError(401, "Account disabled");
    req.staff = { id: staff.id, name: staff.name, email: staff.email, role: staff.role.name, permissions: jp<string[]>(staff.role.permissions, []) };
    next();
  } catch (e) { next(e); }
}

export const has = (perms: string[], p: string) => perms.includes("*") || perms.includes(p) || (p.endsWith(":view") && perms.includes(p.replace(":view", ":manage")));

/* Route guard: can("orders:manage"). "manage" implies "view". */
export const can = (perm: string) => Object.assign((req: Request, _res: Response, next: NextFunction) => {
  if (!req.staff) return next(new HttpError(401, "Sign in required"));
  if (!has(req.staff.permissions, perm)) return next(new HttpError(403, `You don't have permission (${perm})`));
  next();
}, { perm }); // .perm lets lib/openapi.ts show the permission each endpoint needs
