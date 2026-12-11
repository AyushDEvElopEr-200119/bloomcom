export const inr = (n: number | null | undefined) => (n == null ? "–" : `₹${Math.round(n).toLocaleString("en-IN")}`);
export const inrShort = (n: number) => (Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : Math.abs(n) >= 1e3 ? `₹${(n / 1e3).toFixed(1)}k` : `₹${n}`);
export const num = (n: number | null | undefined) => (n == null ? "–" : n.toLocaleString("en-IN"));
export const date = (d?: string | Date | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "–");
export const dateTime = (d?: string | Date | null) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "–");
export const ago = (d?: string | Date | null) => {
  if (!d) return "–"; const s = (Date.now() - +new Date(d)) / 1000;
  if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`; if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`; return date(d);
};
export const title = (s?: string | null) => (s ? s.replace(/[_-]/g, " ").replace(/^\w/, c => c.toUpperCase()) : "");
export const plural = (n: number, w: string) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;
