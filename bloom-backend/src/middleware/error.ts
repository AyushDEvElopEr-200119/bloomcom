import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/http.js";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return res.status(409).json({ error: `That ${String((err.meta?.target as string[] | undefined)?.join(", ") || "value")} is already in use` });
    if (err.code === "P2025") return res.status(404).json({ error: "Record not found" });
    if (err.code === "P2003") return res.status(409).json({ error: "This record is linked to other data and can't be changed that way" });
  }
  // body-parser errors (malformed JSON, body too large) carry their own 4xx status
  const e = err as { status?: number; type?: string };
  if (typeof e?.status === "number" && e.status >= 400 && e.status < 500 && e.type) {
    return res.status(e.status).json({ error: e.status === 413 ? "That request is too large" : "The request could not be read" });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server" });
}
