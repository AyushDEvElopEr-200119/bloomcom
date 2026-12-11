/* Storefront rules shared by the catalogue and order pricing, so the price a shopper sees is the price they pay:
   - flash sales (live ones lower the product price)
   - automatic discount rules (category, brand, cart value, customer group, buy-one-get-one)
   - shipping zones and methods (picked by the delivery address's state or PIN code) */
import { prisma } from "../../lib/prisma.js";
import { jp } from "../../lib/json.js";

const live = (x: { active: boolean; startsAt: Date | null; endsAt: Date | null }, now = new Date()) => x.active && (!x.startsAt || x.startsAt <= now) && (!x.endsAt || x.endsAt >= now);

/* ---------- flash sales ---------- */
export type Flash = { id: number; name: string; discount: number; startsAt: number; endsAt: number; productIds: number[]; live: boolean };
export async function flashSales(): Promise<Flash[]> {
  const now = new Date();
  const rows = await prisma.flashSale.findMany({ where: { active: true, endsAt: { gte: now } }, orderBy: { startsAt: "asc" } });
  return rows.map(f => ({ id: f.id, name: f.name, discount: f.discount, startsAt: f.startsAt.getTime(), endsAt: f.endsAt.getTime(), productIds: jp<number[]>(f.productIds, []), live: f.startsAt <= now }));
}
/* product id → best live flash discount (percent) */
export const flashIndex = (sales: Flash[]) => {
  const m = new Map<number, Flash>();
  for (const s of sales) if (s.live) for (const id of s.productIds) if (!m.has(id) || m.get(id)!.discount < s.discount) m.set(id, s);
  return m;
};
export const salePrice = (price: number, pct?: number) => (pct ? Math.round(price * (1 - pct / 100)) : price);

/* ---------- automatic discount rules ---------- */
export type Rule = { id: number; name: string; kind: string; target: string; type: string; value: number };
export async function activeRules(): Promise<Rule[]> {
  const rows = await prisma.discountRule.findMany({ where: { active: true }, orderBy: { id: "asc" } });
  return rows.filter(r => live(r)).map(r => ({ id: r.id, name: r.name, kind: r.kind, target: r.target.trim(), type: r.type, value: r.value }));
}
export type PriceLine = { productId: number; price: number; qty: number; catSlugs: string[]; brandSlug: string };
const matches = (r: Rule, l: PriceLine) => !r.target || l.catSlugs.includes(r.target) || l.brandSlug === r.target || String(l.productId) === r.target;
const off = (r: Rule, amount: number, units = 1) => (r.type === "pct" ? Math.round(amount * Math.min(100, r.value) / 100) : Math.min(amount, r.value * units));

/* Returns the automatic discount and which rules gave it. Per line the single best item rule applies;
   then the best cart-value rule and the best customer-group rule. Never more than the subtotal. */
export function autoDiscount(rules: Rule[], lines: PriceLine[], group?: string | null) {
  const used = new Map<string, number>();
  const add = (r: Rule, v: number) => { if (v > 0) used.set(r.name, (used.get(r.name) ?? 0) + v); return v; };
  let total = 0;
  for (const l of lines) {
    const amount = l.price * l.qty;
    let best: [Rule, number] | null = null;
    for (const r of rules) {
      let v = 0;
      if ((r.kind === "category" && l.catSlugs.includes(r.target)) || (r.kind === "brand" && l.brandSlug === r.target)) v = off(r, amount, l.qty);
      if (r.kind === "bogo" && matches(r, l)) { const pairs = Math.floor(l.qty / 2); v = off(r, l.price * pairs, pairs); } // every 2nd unit gets the discount (100% = free)
      if (v > 0 && (!best || v > best[1])) best = [r, v];
    }
    if (best) total += add(best[0], best[1]);
  }
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const pickBest = (list: Rule[]) => list.map(r => [r, off(r, subtotal)] as const).sort((a, b) => b[1] - a[1])[0];
  const cart = pickBest(rules.filter(r => r.kind === "cart-value" && subtotal >= (Number(r.target) || 0)));
  if (cart) total += add(cart[0], cart[1]);
  const grp = group ? pickBest(rules.filter(r => r.kind === "group" && r.target.toLowerCase() === group.toLowerCase())) : undefined;
  if (grp) total += add(grp[0], grp[1]);
  total = Math.min(total, subtotal);
  return { amount: total, rules: [...used].map(([name, amount]) => ({ name, amount })) };
}

/* ---------- shipping zones ---------- */
export type ZoneOut = { id: number; name: string; regions: string[]; methods: { id: number; name: string; minDays: number; maxDays: number; rate: number; freeAbove: number | null; codAllowed: boolean }[] };
export async function zones(): Promise<ZoneOut[]> {
  const rows = await prisma.shippingZone.findMany({ where: { active: true }, include: { methods: { where: { active: true }, orderBy: [{ rate: "asc" }, { id: "asc" }] } }, orderBy: { id: "asc" } });
  return rows.filter(z => z.methods.length).map(z => ({ id: z.id, name: z.name, regions: jp<string[]>(z.regions, []), methods: z.methods.map(m => ({ id: m.id, name: m.name, minDays: m.minDays, maxDays: m.maxDays, rate: m.rate, freeAbove: m.freeAbove, codAllowed: m.codAllowed })) }));
}
/* The zone for an address: a PIN prefix match wins, then the state, then the catch-all "*" zone. */
export function zoneFor(list: ZoneOut[], address: { state?: string; pin?: string }) {
  const state = (address.state ?? "").trim().toLowerCase(), pin = (address.pin ?? "").trim();
  const byPin = list.filter(z => z.regions.some(r => /^\d+$/.test(r) && pin.startsWith(r))).sort((a, b) => Math.max(...b.regions.map(r => r.length)) - Math.max(...a.regions.map(r => r.length)))[0];
  return byPin ?? list.find(z => z.regions.some(r => r.toLowerCase() === state)) ?? list.find(z => z.regions.includes("*")) ?? null;
}
export const shipFee = (m: { rate: number; freeAbove: number | null }, subtotal: number) => (m.freeAbove != null && subtotal >= m.freeAbove ? 0 : m.rate);
