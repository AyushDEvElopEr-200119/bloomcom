// LIVE DATA — connects the shop to bloom-backend (the same database Supervision edits).
// The backend's catalogue, branding and checkout settings are copied INTO the existing data
// objects (products, categories, brands, coupons, brand, DELIVERY...), so every page keeps working unchanged.
// If the backend can't be reached, the built-in demo data in seed.js stays in place.
import { products, categories, brands, coupons, faqs, testimonials, COLORS } from "./seed";
import { brand } from "@/lib/brand";
import { DELIVERY, PAYMENTS, CHECKOUT, RULES } from "@/lib/services/orders";

export const API_URL = process.env.BLOOM_API_URL || "http://localhost:4000";
export const live = { on: false, at: 0 };

/* Storefront content and rules from Supervision. Empty / null means "use the shop's built-in design". */
export const site = { sections: null, banners: [], nav: null, pages: null, seo: null, flashSales: [], rules: [], zones: [] };
export const getPage = slug => site.pages?.find(p => p.slug === slug) || null;
/* Homepage section switch: true when Supervision has no entry for it (nothing to hide). */
export const sectionOn = type => { const s = site.sections?.find(x => x.type === type); return s ? s.visible : true; };
export const sectionTitle = (type, fallback) => site.sections?.find(x => x.type === type)?.title || fallback;
export const sectionPos = type => site.sections?.find(x => x.type === type)?.position ?? 999;

/* FAQ page text ("## Group" headings, "Q: ..." / "A: ..." pairs) → [group, question, answer] */
export function parseFaq(text) {
  const out = []; let group = "General";
  for (const block of String(text).split(/\n\s*\n/)) {
    const b = block.trim(); if (!b) continue;
    if (b.startsWith("## ")) { group = b.slice(3).trim(); continue; }
    const q = b.match(/^Q:\s*([\s\S]*?)\n\s*A:\s*([\s\S]*)$/);
    if (q) out.push([group, q[1].trim(), q[2].trim()]);
  }
  return out;
}

const byName = Object.fromEntries(Object.values(COLORS).map(c => [c.name.toLowerCase(), c]));
const colour = n => byName[String(n).toLowerCase()] || { name: n, hex: "#9a948e", f: "none" };
const fill = (arr, items) => { arr.splice(0, arr.length, ...items); };
const hex = v => (/^#[0-9a-f]{3,8}$/i.test(String(v || "")) ? v : null);

function shapeProduct(p) {
  const colors = p.colors.length ? p.colors.map(colour) : [COLORS.orig];
  return {
    ...p,
    colors,
    trending: !!p.featured || p.badge === "Trending" || p.rating >= 4.7,
    specs: p.specs?.length ? p.specs : [["Brand", p.brand || "—"], ["Category", [p.cat, p.sub].filter(Boolean).join(" › ")], ["SKU", p.sku]],
    desc: p.desc || `${p.name}${p.brand ? ` by ${p.brand}` : ""}.`,
  };
}

/* Copies one /api/store/bootstrap response into the shared data objects. Safe to call repeatedly. */
export function applyCatalog(d) {
  if (!d || !Array.isArray(d.products)) return;
  if (d.at && d.at === live.at) return;
  fill(products, d.products.map(shapeProduct));
  fill(categories, d.categories);
  fill(brands, d.brands);
  fill(coupons, d.coupons);
  const c0 = d.content || {};
  Object.assign(site, { sections: c0.sections?.length ? c0.sections : null, banners: c0.banners || [], nav: c0.nav || null, pages: c0.pages || null, seo: c0.seo || null, flashSales: d.flashSales || [], rules: d.rules || [], zones: d.zones || [] });
  fill(RULES, site.rules);
  const faqPage = getPage("faq"); const parsed = faqPage ? parseFaq(faqPage.content) : [];
  if (parsed.length) fill(faqs, parsed);
  if (c0.testimonials?.length >= 3) fill(testimonials, c0.testimonials);
  // delivery options before an address is chosen: the catch-all zone ("*") from Shipping › Zones
  const anyZone = site.zones.find(z => z.regions.includes("*")) || site.zones[0];
  if (anyZone) fill(DELIVERY, anyZone.methods.map(methodOption));
  const s = d.store || {};
  Object.assign(brand, {
    name: s.name || brand.name, tagline: s.tagline || brand.tagline, company: s.company || brand.company, email: s.email || brand.email,
    phone: s.phone || brand.phone, address: s.address || brand.address, orderPrefix: s.orderPrefix || brand.orderPrefix,
    socials: s.socials?.length ? s.socials : brand.socials, announcement: s.announcement ?? "",
    colors: { ...brand.colors, brand1: hex(s.colors?.brand1) || brand.colors.brand1, brand2: hex(s.colors?.brand2) || brand.colors.brand2, mid: hex(s.colors?.mid) || brand.colors.mid },
  });
  const c = d.checkout || {};
  if (c.freeShippingAbove != null) brand.freeShipOver = c.freeShippingAbove;
  if (!anyZone && DELIVERY[0]?.id === "std") { // no zones set up: keep the three built-in options with the store's fees
    if (c.freeShippingAbove != null) DELIVERY[0].freeOver = c.freeShippingAbove;
    if (c.standardFee != null) DELIVERY[0].fee = c.standardFee;
    if (c.expressFee != null && DELIVERY[1]) DELIVERY[1].fee = c.expressFee;
    if (c.scheduledFee != null && DELIVERY[2]) DELIVERY[2].fee = c.scheduledFee;
  }
  Object.assign(CHECKOUT, {
    codEnabled: c.codEnabled ?? true, codFee: c.codFee ?? CHECKOUT.codFee, codMax: c.codMaxOrder ?? CHECKOUT.codMax, returnDays: c.returnDays ?? CHECKOUT.returnDays,
    pointsEnabled: c.pointsEnabled ?? CHECKOUT.pointsEnabled, pointsPer100: c.pointsPer100 ?? CHECKOUT.pointsPer100, maxPointsPct: c.maxPointsPct ?? CHECKOUT.maxPointsPct,
    gstEnabled: c.gstEnabled ?? CHECKOUT.gstEnabled, taxRate: c.taxRate ?? CHECKOUT.taxRate,
  });
  const cod = PAYMENTS.find(p => p.id === "cod"); if (cod) { cod.fee = CHECKOUT.codFee; cod.max = CHECKOUT.codMax; }
  live.on = true; live.at = d.at || Date.now();
}

/* A shipping method from Supervision as a checkout delivery option. */
const methodOption = m => ({ id: m.id, label: m.name, days: [m.minDays, m.maxDays], fee: m.rate, freeOver: m.freeAbove ?? undefined, cod: m.codAllowed });
/* Delivery options for an address: PIN prefix match, then state, then the catch-all zone. */
export function deliveryOptions(address) {
  if (!site.zones.length) return DELIVERY;
  const state = String(address?.state || "").trim().toLowerCase(), pin = String(address?.pin || "").trim();
  const z = site.zones.filter(z => z.regions.some(r => /^\d+$/.test(r) && pin.startsWith(r)))[0]
    || site.zones.find(z => z.regions.some(r => r.toLowerCase() === state))
    || site.zones.find(z => z.regions.includes("*"));
  return z ? z.methods.map(methodOption) : [];
}

/* CSS that applies the store's brand colours (values are validated hex codes). */
export const brandCss = () => `:root{--brand-1:${brand.colors.brand1};--brand-2:${brand.colors.brand2};--brand-mid:${brand.colors.mid}}`;

/* Server side: fetch the catalogue (shared by every page in a request, refreshed every few seconds). */
let cache = { t: 0, data: null, p: null };
export async function loadCatalog() {
  if (typeof window !== "undefined") return live.on ? true : null;
  if (cache.data && Date.now() - cache.t < 3000) return cache.data;
  cache.p ??= (async () => {
    try {
      const r = await fetch(`${API_URL}/api/store/bootstrap`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      applyCatalog(data);
      cache = { t: Date.now(), data, p: null };
      return data;
    } catch (e) {
      if (!cache.warned) console.warn(`[bloom] Backend not reachable at ${API_URL} (${e.message}). Showing demo catalogue.`);
      cache = { ...cache, t: Date.now(), p: null, warned: true };
      return cache.data; // last good copy, or null → demo data
    }
  })();
  return cache.p;
}

/* Browser side: small JSON helper for the store API (proxied through this site at /api/store). */
/* method defaults to POST with a body, GET without. Errors carry the HTTP status (e.g. 401 = signed out). */
export async function storeApi(path, body, method = body ? "POST" : "GET") {
  const r = await fetch(`/api/store${path}`, method === "GET" ? { cache: "no-store", credentials: "same-origin" } : { method, credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error === "Validation failed" && j.details?.[0]?.message ? j.details[0].message : j.error || "Something went wrong. Please try again."), { status: r.status });
  return j;
}
