// DEMO DATA STORE — a tiny localStorage-backed store with "bloom:" keys.
// It stands in for a backend so the storefront (and later the admin) share one source of truth.
// Replace the services in lib/services with API calls; pages never touch this file directly.

const P = "bloom:";
const DEFAULTS = {
  addresses: [],
  notifications: [
    { id: "n1", at: Date.UTC(2026, 11, 8), title: "Welcome to Bloom", body: "You've got 250 welcome points. Use them on your first order.", read: false, href: "/account/points" },
    { id: "n2", at: Date.UTC(2026, 11, 9), title: "Weekend sale is live", body: "Extra 10% off with code WEEKEND10, this weekend only.", read: false, href: "/account/coupons" },
  ],
  points: [{ id: "p0", at: Date.UTC(2026, 11, 8), label: "Welcome bonus", pts: 250 }],
  tickets: [],
  reviews: [],
  profile: null,
  usedCoupons: [],
};

const isBrowser = () => typeof window !== "undefined";
export function get(key) {
  if (!isBrowser()) return structuredClone(DEFAULTS[key] ?? null);
  try { const v = localStorage.getItem(P + key); return v == null ? structuredClone(DEFAULTS[key] ?? null) : JSON.parse(v); }
  catch { return structuredClone(DEFAULTS[key] ?? null); }
}
export function set(key, value) {
  if (!isBrowser()) return value;
  localStorage.setItem(P + key, JSON.stringify(value));
  window.dispatchEvent(new CustomEvent("bloom:db", { detail: key }));
  return value;
}
export const update = (key, fn) => set(key, fn(get(key)));
export const uid = (p = "") => p + Date.now().toString(36).slice(-5).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();

/* Wipes demo data (cart, orders, account) so a sales demo can start fresh. */
export function resetDemo() {
  if (!isBrowser()) return;
  Object.keys(localStorage).filter(k => k.startsWith(P) || ["cart", "wish", "recent", "orders", "user", "favCat", "compare"].includes(k)).forEach(k => localStorage.removeItem(k));
  location.href = "/";
}
