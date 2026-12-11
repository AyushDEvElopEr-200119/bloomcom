// Catalogue queries over the demo data. Swap these for API calls when a backend exists.
import { products, categories, brands, coupons, faqs, testimonials } from "@/lib/data/seed";
export { products, categories, brands, coupons, faqs, testimonials };

export const getCategory = slug => categories.find(c => c.slug === slug);
export const getBrand = slug => brands.find(b => b.slug === slug);
export const getCoupon = code => coupons.find(c => c.code === String(code || "").trim().toUpperCase());

export const SORTS = { pop: ["Most popular", (a, b) => b.rating - a.rating], new: ["Newest", (a, b) => b.createdAt - a.createdAt], best: ["Best selling", (a, b) => b.sold - a.sold], low: ["Price: low to high", (a, b) => a.price - b.price], high: ["Price: high to low", (a, b) => b.price - a.price], off: ["Biggest discount", (a, b) => (b.mrp - b.price) / b.mrp - (a.mrp - a.price) / a.mrp] };

export function query({ q = "", cats = [], sub, brands: bs = [], max = Infinity, minR = 0, inStock = false, sort = "pop", list = products } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const l = list.filter(p =>
    (!cats.length || cats.includes(p.cat)) && (!sub || p.subSlug === sub) && (!bs.length || bs.includes(p.brand)) &&
    p.price <= max && p.rating >= minR && (!inStock || p.stock > 0) &&
    words.every(w => `${p.name} ${p.cat} ${p.sub} ${p.brand} ${p.badge || ""}`.toLowerCase().includes(w)));
  return [...l].sort((SORTS[sort] || SORTS.pop)[1]);
}

export const trending = () => products.filter(p => p.trending).sort((a, b) => b.rating - a.rating);
export const newArrivals = () => [...products].sort((a, b) => b.createdAt - a.createdAt).slice(0, 16);
export const bestSellers = () => [...products].sort((a, b) => b.sold - a.sold).slice(0, 16);
export const flashDeals = () => [...products].sort((a, b) => (b.mrp - b.price) / b.mrp - (a.mrp - a.price) / a.mrp).slice(0, 8);
export function recommended(favCat, recent = []) {
  const seen = new Set(recent);
  const pool = products.filter(p => !seen.has(p.id));
  return [...pool].sort((a, b) => (b.cat === favCat) - (a.cat === favCat) || b.rating - a.rating).slice(0, 10);
}
export const stockLabel = p => p.stock === 0 ? ["Out of stock", "bad"] : p.stock < 10 ? [`Only ${p.stock} left`, "warn"] : ["In stock", "ok"];
