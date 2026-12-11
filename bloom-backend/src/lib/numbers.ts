import { prisma } from "./prisma.js";
/* Human-readable document numbers: BL10001, RT1001, RF1001, INV-2026-0001 … */
const counters: Record<string, () => Promise<number>> = {
  order: () => prisma.order.count(), return: () => prisma.returnRequest.count(), refund: () => prisma.refund.count(),
  invoice: () => prisma.invoice.count(), credit: () => prisma.creditNote.count(), po: () => prisma.purchaseOrder.count(), ticket: () => prisma.ticket.count(),
};
const fmt: Record<string, (n: number) => string> = {
  order: n => `BL${10000 + n}`, return: n => `RT${1000 + n}`, refund: n => `RF${1000 + n}`,
  invoice: n => `INV-${new Date().getFullYear()}-${String(n).padStart(5, "0")}`, credit: n => `CN-${new Date().getFullYear()}-${String(n).padStart(4, "0")}`,
  po: n => `PO-${1000 + n}`, ticket: n => `TK${5000 + n}`,
};
export async function nextNumber(kind: keyof typeof fmt) { return fmt[kind]((await counters[kind]()) + 1); }
