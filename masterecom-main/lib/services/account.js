"use client";
// Customer account data. Without the backend it lives in this browser only (demo).
// Connected and signed in to a real account (user.account), addresses, points, wishlist and order
// history come from bloom-backend; this browser only keeps a copy for fast display.
// Support tickets and reviews are sent to the backend whenever it's connected.
import { useEffect, useState } from "react";
import { get, set, update, uid } from "@/lib/data/db";
import { live, storeApi } from "@/lib/data/live";

const me = () => { try { return JSON.parse(localStorage.getItem("user")); } catch { return null; } };
export const remote = () => live.on && !!me()?.account; // signed in to a real account

/* ---------- real accounts (backend) ---------- */
const toAddr = a => ({ id: a.id, label: a.label, name: a.name, phone: a.phone, line: a.line, city: a.city, state: a.state, pin: a.pin, def: a.isDefault });
const fromAddr = a => ({ label: a.label || "Home", name: a.name, phone: a.phone, line: a.line, city: a.city, state: a.state, pin: String(a.pin), isDefault: !!a.def });
const toPoints = p => p.entries.map(e => ({ id: "s" + e.id, at: e.at, label: e.ref ? `${e.reason} · ${e.ref}` : e.reason, pts: e.points }));
export const account = {
  me: () => storeApi("/account/me").then(r => r.user),
  signup: d => storeApi("/account/signup", d),
  verify: d => storeApi("/account/verify", d),
  login: d => storeApi("/account/login", d).then(r => r.user),
  logout: () => storeApi("/account/logout", {}).catch(() => {}),
  forgot: email => storeApi("/account/forgot", { email }),
  reset: (token, password) => storeApi("/account/reset", { token, password }).then(r => r.user),
  update: d => storeApi("/account/me", d, "PATCH").then(r => r.user),
  password: (current, password) => storeApi("/account/password", { current, password }),
  emailCode: () => storeApi("/account/email-code", {}),
  orders: () => storeApi("/account/orders"),
  wishlist: () => storeApi("/account/wishlist"),
  saveWishlist: ids => storeApi("/account/wishlist", { ids: ids.map(Number).filter(Boolean) }, "PUT").catch(() => {}),
  /* copies addresses and points from the account into this browser's cache */
  async pull() {
    const [a, p] = await Promise.all([storeApi("/account/addresses"), storeApi("/account/points")]);
    set("addresses", a.map(toAddr)); set("points", toPoints(p)); set("pointsCfg", { enabled: p.enabled, maxPct: p.maxPct, per100: p.per100, balance: p.balance });
  },
  /* signing out of a real account removes its data from this browser */
  forget() { ["addresses", "points", "pointsCfg", "profile"].forEach(k => localStorage.removeItem("bloom:" + k)); dispatchEvent(new CustomEvent("bloom:db")); },
};
const TK_STATUS = { open: "Open", pending: "Awaiting your reply", on_hold: "On hold", resolved: "Resolved", closed: "Closed" };
const fromSrvTicket = (t, s) => ({ ...t, status: TK_STATUS[s.status] || s.status, thread: s.thread });
const saveTicket = (id, fn) => update("tickets", l => l.map(t => t.id === id ? fn(t) : t));
const findTicket = id => (get("tickets") || []).find(x => x.id === id);
const tkPath = (id, action) => `/tickets/${encodeURIComponent(id)}/${action}`;

/* Subscribe a component to one key of the demo store. */
export function useDb(key) {
  const [v, setV] = useState(() => get(key));
  useEffect(() => {
    setV(get(key));
    const on = e => { if (!e.detail || e.detail === key) setV(get(key)); };
    addEventListener("bloom:db", on); return () => removeEventListener("bloom:db", on);
  }, [key]);
  return v;
}

const setAddrs = list => set("addresses", list.map(toAddr));
export const addresses = {
  /* returns the saved address (a promise when signed in to a real account) */
  save(a) {
    if (remote()) {
      const before = new Set((get("addresses") || []).map(x => x.id));
      return storeApi(a.id ? `/account/addresses/${a.id}` : "/account/addresses", fromAddr(a), a.id ? "PUT" : "POST")
        .then(l => { setAddrs(l); const x = a.id ? l.find(y => y.id === a.id) : l.find(y => !before.has(y.id)); return x && toAddr(x); });
    }
    let saved;
    update("addresses", list => {
    let l = a.id ? list.map(x => x.id === a.id ? { ...x, ...a } : x) : [...list, { ...a, id: uid("a") }];
    if (a.def || l.length === 1) { const id = a.id || l[l.length - 1].id; l = l.map(x => ({ ...x, def: x.id === id })); }
    saved = a.id ? l.find(x => x.id === a.id) : l[l.length - 1];
    return l;
  });
    return saved; },
  remove(id) { if (remote()) return storeApi(`/account/addresses/${id}`, undefined, "DELETE").then(setAddrs); return update("addresses", list => { const l = list.filter(x => x.id !== id); if (l.length && !l.some(x => x.def)) l[0].def = true; return l; }); },
  setDefault(id) { if (remote()) return storeApi(`/account/addresses/${id}/default`, {}).then(setAddrs); return update("addresses", list => list.map(x => ({ ...x, def: x.id === id }))); },
};

export const points = {
  balance: list => list.reduce((a, x) => a + x.pts, 0),
  add(label, pts) { if (pts && !remote()) update("points", l => [{ id: uid("p"), at: Date.now(), label, pts }, ...l]); },
};

export const notifications = {
  push(title, body, href) { update("notifications", l => [{ id: uid("n"), at: Date.now(), title, body, href, read: false }, ...l]); },
  read(id) { update("notifications", l => l.map(n => id == null || n.id === id ? { ...n, read: true } : n)); },
  remove(id) { update("notifications", l => l.filter(n => n.id !== id)); },
};

export const tickets = {
  /* Connected: created in the backend (returns a promise) and numbered there, e.g. TK5061. */
  async createRemote({ subject, topic, order, message, name, email }) {
    const s = await storeApi("/tickets", { subject, topic: topic || "Other", order: order || null, message, name, email });
    const t = fromSrvTicket({ id: s.number, subject, topic, order, at: s.at, name, email, remote: { email } }, s);
    update("tickets", l => [t, ...l.filter(x => x.id !== t.id)]); return t;
  },
  async sync(id) {
    const t = findTicket(id); if (!t?.remote) return;
    try { const s = await storeApi(tkPath(id, "lookup"), { email: t.remote.email }); saveTicket(id, x => fromSrvTicket(x, s)); } catch {}
  },
  create({ subject, topic, order, message, name, email }) {
    if (live.on && email) return tickets.createRemote({ subject, topic, order, message, name, email });
    const t = { id: "TK" + uid(), subject, topic, order, status: "Open", at: Date.now(), name, email, thread: [{ from: "you", at: Date.now(), text: message }, { from: "Bloom support", at: Date.now() + 1000, text: "Thanks for reaching out. A support specialist will reply within 24 hours. (Demo: auto-reply)" }] };
    update("tickets", l => [t, ...l]); return t;
  },
  reply(id, text) {
    const t = findTicket(id);
    if (t?.remote) {
      saveTicket(id, x => ({ ...x, thread: [...x.thread, { from: "you", at: Date.now(), text }] }));
      return storeApi(tkPath(id, "reply"), { email: t.remote.email, text }).then(s => saveTicket(id, x => fromSrvTicket(x, s))).catch(() => {});
    }
    update("tickets", l => l.map(t => t.id === id ? { ...t, status: "Awaiting support", thread: [...t.thread, { from: "you", at: Date.now(), text }] } : t)); },
  close(id) {
    const t = findTicket(id);
    if (t?.remote) {
      saveTicket(id, x => ({ ...x, status: "Closed" }));
      return storeApi(tkPath(id, "close"), { email: t.remote.email }).then(s => saveTicket(id, x => fromSrvTicket(x, s))).catch(() => {});
    }
    update("tickets", l => l.map(t => t.id === id ? { ...t, status: "Closed" } : t)); },
};

export const reviews = {
  save(r) {
    const u = me(); // staff approve it in Supervision before it counts
    if (live.on && u?.email) storeApi("/reviews", { productId: Number(r.pid), email: u.email, name: u.name || "Customer", rating: r.rating, title: r.title, body: r.text }).catch(() => {});
    update("reviews", l => [{ ...r, id: uid("r"), at: Date.now() }, ...l.filter(x => !(x.pid === r.pid && x.order === r.order))]); },
  remove(id) { update("reviews", l => l.filter(r => r.id !== id)); },
};

export const profile = {
  save(p) { set("profile", p); }, // date of birth and gender stay in this browser
};
