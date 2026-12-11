// Kept for existing imports. The catalogue now lives in lib/data/seed.js (demo data).
export { products, categories, brands, img } from "./data/seed";
import { products } from "./data/seed";
export const getProduct = id => products.find(p => p.id === Number(id));
export const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");
export const off = p => Math.round((1 - p.price / p.mrp) * 100);
