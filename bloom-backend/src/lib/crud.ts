import { Router, type Request } from "express";
import type { ZodObject, ZodRawShape } from "zod";
import { prisma } from "./prisma.js";
import { ah, idParam, listQuery, notFound, paged, parse } from "./http.js";
import { logActivity } from "./activity.js";
import { can } from "../middleware/auth.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Opts = {
  model: keyof typeof prisma & string;
  module: string; // permission module, e.g. "marketing"
  entity: string; // activity label, e.g. "coupon"
  schema: ZodObject<ZodRawShape>;
  search?: string[]; // fields matched by ?q=
  sortable?: string[];
  defaultSort?: string;
  filters?: (req: Request) => Record<string, unknown>; // extra where clauses from query params
  include?: Record<string, unknown>;
  toDb?: (data: any) => any; // e.g. stringify JSON fields
  fromDb?: (row: any) => any; // e.g. parse JSON fields, mask secrets
  label?: (row: any) => string;
  canDelete?: (row: any) => Promise<string | null> | string | null; // return a reason to block deletion
};

/* Standard list / get / create / update / delete / bulk-delete router for simple resources. */
export function crud(o: Opts) {
  const r = Router();
  const db = (prisma as any)[o.model];
  const out = (row: any) => (o.fromDb ? o.fromDb(row) : row);
  const name = (row: any) => (o.label ? o.label(row) : row.name ?? row.title ?? row.code ?? `#${row.id}`);

  r.get("/", can(`${o.module}:view`), ah(async (req, res) => {
    const lq = listQuery(req, o.sortable ?? ["id"], o.defaultSort ?? "id");
    const where: any = { ...(o.filters?.(req) ?? {}) };
    if (lq.q && o.search?.length) where.OR = o.search.map(f => ({ [f]: { contains: lq.q } }));
    const [rows, total] = await Promise.all([
      db.findMany({ where, include: o.include, orderBy: { [lq.sort!]: lq.dir }, skip: lq.skip, take: lq.pageSize }),
      db.count({ where }),
    ]);
    res.json(paged(rows.map(out), total, lq));
  }));

  r.get("/:id", can(`${o.module}:view`), ah(async (req, res) => {
    const row = await db.findUnique({ where: { id: idParam(req) }, include: o.include });
    if (!row) throw notFound(o.entity);
    res.json(out(row));
  }));

  r.post("/", can(`${o.module}:manage`), ah(async (req, res) => {
    const data = parse(o.schema, req.body);
    const row = await db.create({ data: o.toDb ? o.toDb(data) : data });
    await logActivity(req, `${o.entity}.create`, o.entity, row.id, `Created ${o.entity} ${name(row)}`);
    res.status(201).json(out(row));
  }));

  r.patch("/:id", can(`${o.module}:manage`), ah(async (req, res) => {
    const id = idParam(req);
    const data = parse(o.schema.partial(), req.body);
    const row = await db.update({ where: { id }, data: o.toDb ? o.toDb(data) : data });
    await logActivity(req, `${o.entity}.update`, o.entity, id, `Updated ${o.entity} ${name(row)}`);
    res.json(out(row));
  }));

  r.delete("/:id", can(`${o.module}:manage`), ah(async (req, res) => {
    const id = idParam(req);
    const row = await db.findUnique({ where: { id } });
    if (!row) throw notFound(o.entity);
    const block = await o.canDelete?.(row);
    if (block) return res.status(409).json({ error: block });
    await db.delete({ where: { id } });
    await logActivity(req, `${o.entity}.delete`, o.entity, id, `Deleted ${o.entity} ${name(row)}`);
    res.json({ ok: true });
  }));

  r.post("/bulk-delete", can(`${o.module}:manage`), ah(async (req, res) => {
    const ids: number[] = (req.body?.ids ?? []).map(Number).filter(Number.isInteger);
    let deleted = 0; const blocked: string[] = [];
    for (const id of ids) {
      const row = await db.findUnique({ where: { id } }); if (!row) continue;
      const block = await o.canDelete?.(row); if (block) { blocked.push(`${name(row)}: ${block}`); continue; }
      await db.delete({ where: { id } }); deleted++;
    }
    if (deleted) await logActivity(req, `${o.entity}.bulk-delete`, o.entity, null, `Deleted ${deleted} ${o.entity}(s)`);
    res.json({ deleted, blocked });
  }));

  (r as any).__crudSchema = o.schema; // read by lib/openapi.ts to document create/update bodies
  return r;
}
