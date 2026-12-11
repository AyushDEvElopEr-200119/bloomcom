import type { Request } from "express";
import { prisma } from "./prisma.js";
/* Audit trail for every admin change. */
export function logActivity(req: Request | null, action: string, entity: string, entityId: string | number | null, summary: string) {
  const s = req?.staff;
  return prisma.activityLog.create({ data: { staffId: s?.id, staffName: s?.name ?? "system", action, entity, entityId: entityId == null ? null : String(entityId), summary } });
}
export const notifyAdmins = (title: string, body: string, href?: string) => prisma.notification.create({ data: { title, body, href } });
