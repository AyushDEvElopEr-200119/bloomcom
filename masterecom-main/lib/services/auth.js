"use client";
// Sign-in helpers. Connected to the backend, codes are created and checked there (lib/services/account.js);
// this file only remembers which code is pending. Email isn't connected yet, so in test mode the backend
// returns the code and the page shows it, clearly labelled. Offline, everything stays in this browser (demo).
const K = "bloom:otp";
/* Where to go after signing in: only a page on this store. "https://…", "//other.site" or "/\other.site" become "/",
   so a shared link can't send customers to another website right after they sign in. */
export const safeNext = n => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/");
export const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e).trim());

export function sendOtp(target, purpose) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  sessionStorage.setItem(K, JSON.stringify({ target, purpose, code, at: Date.now() }));
  return code; // returned only so the demo can display it
}
/* connected: the backend made the code; keep who it's for (and the test-mode code, if any) */
export function setPendingOtp(target, purpose, devCode) { sessionStorage.setItem(K, JSON.stringify({ target, purpose, code: devCode || null, remote: true, at: Date.now() })); }
export const pendingOtp = () => { try { return JSON.parse(sessionStorage.getItem(K)); } catch { return null; } };
export function checkOtp(code) {
  const p = pendingOtp();
  if (!p) return "This code has expired. Send a new one.";
  if (Date.now() - p.at > 10 * 60e3) return "This code has expired. Send a new one.";
  if (String(code) !== p.code) return "That code doesn't match. Check and try again.";
  return null;
}
export const clearOtp = () => sessionStorage.removeItem(K);
export const nameFromEmail = email => email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
