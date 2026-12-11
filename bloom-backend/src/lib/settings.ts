import { prisma } from "./prisma.js";
import { jp, js } from "./json.js";

/* Every settings section and its defaults. The admin Settings screens are generated from these keys. */
export const DEFAULT_SETTINGS = {
  general: { storeName: "Bloom", legalName: "Subupee Infotech Pvt. Ltd.", tagline: "Shop in bloom", email: "hello@bloom.shop", phone: "+91 80 4000 2026", address: "4th Floor, 80 Feet Road, Koramangala, Bengaluru 560034", gstin: "29ABCDE1234F1Z5", timezone: "Asia/Kolkata", currency: "INR", language: "en-IN", orderPrefix: "BL" },
  branding: { primary: "#E5487A", secondary: "#F7A23B", accent: "#EE6F55", logoText: "bloom", logoUrl: "", faviconUrl: "", font: "Sofia Sans", radius: 18, darkMode: true },
  theme: { template: "bloom-classic", headerStyle: "floating", productCard: "rounded", announcement: "Free delivery over ₹499 · 20% off your first order with BLOOM20", announcementOn: true },
  seo: { title: "Bloom | Shop in bloom", description: "Electronics, fashion, home, beauty and more. Free delivery over ₹499.", ogImage: "", robots: "index,follow", sitemap: true },
  domain: { primary: "bloom.shop", forceHttps: true, connected: false },
  social: { instagram: "https://instagram.com/", facebook: "https://facebook.com/", x: "https://x.com/", youtube: "https://youtube.com/", linkedin: "" },
  tax: { pricesIncludeTax: true, defaultRate: 18, gstEnabled: true, showTaxBreakup: true },
  checkout: { guestCheckout: true, codEnabled: true, codMaxOrder: 10000, codFee: 49, freeShippingAbove: 499, standardFee: 49, minOrder: 0, pointsEnabled: true, pointsPer100: 5, maxPointsPct: 50 },
  orders: { autoConfirmPrepaid: true, cancelWindow: "before_shipping", returnDays: 30, exchangeDays: 30, lowStockAlert: true, invoicePrefix: "INV" },
  notifications: { orderPlaced: true, orderShipped: true, orderDelivered: true, refundIssued: true, lowStock: true, newTicket: true, adminEmail: "ops@bloom.shop" },
  security: { require2faForOwners: false, sessionHours: 12, passwordMinLength: 10, allowedIps: "" },
  localization: { country: "IN", dateFormat: "DD MMM YYYY", weightUnit: "g", dimensionUnit: "cm" },
} as const;
export type SettingsKey = keyof typeof DEFAULT_SETTINGS;
export const SETTINGS_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingsKey[];

export async function getSetting<K extends SettingsKey>(key: K): Promise<(typeof DEFAULT_SETTINGS)[K]> {
  const row = await prisma.setting.findUnique({ where: { key } });
  return { ...DEFAULT_SETTINGS[key], ...jp(row?.value, {}) };
}
export async function setSetting(key: SettingsKey, value: Record<string, unknown>) {
  const merged = { ...(await getSetting(key)), ...value };
  await prisma.setting.upsert({ where: { key }, create: { key, value: js(merged) }, update: { value: js(merged) } });
  return merged;
}
