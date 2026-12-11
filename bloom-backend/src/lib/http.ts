import type { NextFunction, Request, Response, RequestHandler } from "express";
import type { ZodTypeAny, z } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}
export const notFound = (what = "Resource") => new HttpError(404, `${what} not found`);
export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, details);

/* Wraps async route handlers so thrown errors reach the error middleware. */
export const ah = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res, next).catch(next); };

export function parse<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw new HttpError(422, "Validation failed", r.error.issues.map(i => ({ path: i.path.join("."), message: i.message })));
  return r.data;
}

export type ListQuery = { q: string; page: number; pageSize: number; skip: number; sort?: string; dir: "asc" | "desc"; status?: string; from?: Date; to?: Date; [k: string]: unknown };
/* Standard list parameters: ?q=&page=&pageSize=&sort=field&dir=asc|desc&status=&from=&to= */
export function listQuery(req: Request, sortable: string[] = [], defaultSort = "id"): ListQuery {
  const q = String(req.query.q ?? "").trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 20));
  const sortIn = String(req.query.sort ?? "");
  const sort = sortable.includes(sortIn) ? sortIn : defaultSort;
  const dir = req.query.dir === "asc" ? "asc" : "desc";
  const status = req.query.status ? String(req.query.status) : undefined;
  const from = req.query.from ? new Date(String(req.query.from)) : undefined;
  const to = req.query.to ? new Date(String(req.query.to)) : undefined;
  return { ...req.query, q, page, pageSize, skip: (page - 1) * pageSize, sort, dir, status, from, to };
}
export const paged = <T>(data: T[], total: number, lq: ListQuery) => ({ data, total, page: lq.page, pageSize: lq.pageSize, pages: Math.max(1, Math.ceil(total / lq.pageSize)) });

export const idParam = (req: Request) => { const id = Number(req.params.id); if (!Number.isInteger(id) || id < 1) throw badRequest("Invalid id"); return id; };
