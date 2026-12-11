"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";
import { inr, getProduct } from "@/lib/products";
import { brand } from "@/lib/brand";
import { live, storeApi } from "@/lib/data/live";
import { fromServer, PAYMENTS } from "@/lib/services/orders";
import { account } from "@/lib/services/account";
const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);
/* An order from the account's history that this browser hasn't seen (e.g. placed on another device) */
const orderFromAccount = (s, email) => {
  const items = s.items.map((i, k) => ({ key: `${i.productId ?? "x"}-${k}`, id: i.productId ?? 0, name: i.name, price: i.price, img: i.image || getProduct(i.productId)?.img, size: i.options && i.options !== "Default" ? i.options : undefined, qty: i.qty }));
  const pm = PAYMENTS.find(p => p.id === s.paymentMethod);
  const base = { id: s.number, at: s.placedAt, items, total: s.subtotal, address: s.address, delivery: { id: null, label: s.deliveryOption }, payment: { method: s.paymentMethod, label: pm?.label || s.paymentMethod },
    subtotal: s.subtotal, discount: s.discount, ship: s.shippingFee, codFee: s.codFee, pointsUsed: s.pointsUsed || 0, tax: s.tax, remote: { email }, acct: true };
  return { ...base, ...fromServer(base, s) };
};
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

/* Shrinks a copy of the product image and flies it into the bag icon. */
function flyToBag(fromEl) {
  const bag = document.querySelector(".cart-btn"); if (!fromEl || !bag) return;
  const a = fromEl.getBoundingClientRect(), b = bag.getBoundingClientRect();
  const clone = fromEl.cloneNode(true);
  Object.assign(clone.style, { position: "fixed", left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", borderRadius: "24px", objectFit: "cover", zIndex: 999, pointerEvents: "none", margin: 0 });
  document.body.appendChild(clone);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  clone.animate([
    { transform: "translate(0,0) scale(1)", opacity: 1 },
    { transform: `translate(${dx * .5}px,${dy - 120}px) scale(.45) rotate(-8deg)`, opacity: 1, offset: .55 },
    { transform: `translate(${dx}px,${dy}px) scale(.05)`, opacity: .4 },
  ], { duration: 850, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => {
    clone.remove(); bag.animate([{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }], { duration: 400 });
  };
}

export function StoreProvider({ children }) {
  const [items, setItems] = useState([]);
  const [wish, setWish] = useState([]);
  const [recent, setRecent] = useState([]);
  const [orders, setOrders] = useState([]);
  const [theme, setTheme] = useState("light");
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [quick, setQuick] = useState(null);
  const [search, setSearch] = useState(false);
  const [favCat, setFavCatState] = useState(null);
  const [user, setUser] = useState(null);
  const [compare, setCompare] = useState([]);

  useEffect(() => {
    setItems(load("cart", []).map(x => ({ ...x, key: x.key || String(x.id) }))); setWish(load("wish", [])); setRecent(load("recent", [])); setOrders(load("orders", [])); setFavCatState(load("favCat", null)); const u0 = load("user", null); setUser(live.on && !u0?.account ? null : u0); // connected: demo sign-ins no longer count setCompare(load("compare", []));
    setTheme(load("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")); setReady(true);
  }, []);
  /* Connected: who is signed in comes from the backend session (an httpOnly cookie), not from this browser.
     A demo sign-in from before the shop was connected is dropped. */
  const userRef = useRef(user); userRef.current = user;
  const wishRef = useRef(wish); wishRef.current = wish;
  const syncAccount = useCallback(async (u, mergeWish) => {
    if (!u) return;
    account.pull().catch(() => {});
    try {
      const w = await account.wishlist();
      if (mergeWish) { const all = [...new Set([...w, ...wishRef.current.map(Number)])]; setWish(all); if (all.length !== w.length) account.saveWishlist(all); }
      else setWish(w);
    } catch {}
    try {
      const list = await account.orders();
      setOrders(os => {
        const byId = new Map(os.map(o => [o.id, o]));
        const merged = list.map(s => { const o = byId.get(s.number); return o ? { ...o, acct: true, ...fromServer(o, s) } : orderFromAccount(s, u.email); });
        const ids = new Set(list.map(s => s.number));
        return [...merged, ...os.filter(o => !ids.has(o.id))].sort((a, b) => b.at - a.at);
      });
    } catch {}
  }, []);
  useEffect(() => {
    if (!ready || !live.on) return;
    account.me().then(u => {
      const local = userRef.current;
      if (u) { setUserSaved({ ...u, account: true }); syncAccount(u, !local?.account); }
      else if (local) { setUserSaved(null); if (local.account) { account.forget(); setOrders(os => os.filter(o => !o.acct)); } }
    }).catch(() => {});
  }, [ready, syncAccount]);
  // wishlist changes are saved to the account
  const wishSaved = useRef(null);
  useEffect(() => {
    if (!ready || !user?.account) return;
    const key = JSON.stringify(wish); if (wishSaved.current === null) { wishSaved.current = key; return; }
    if (key === wishSaved.current) return; wishSaved.current = key;
    const t = setTimeout(() => account.saveWishlist(wish), 600); return () => clearTimeout(t);
  }, [wish, user, ready]);

  useEffect(() => { if (!ready) return;
    localStorage.setItem("cart", JSON.stringify(items)); localStorage.setItem("wish", JSON.stringify(wish));
    localStorage.setItem("recent", JSON.stringify(recent)); localStorage.setItem("orders", JSON.stringify(orders));
    localStorage.setItem("theme", JSON.stringify(theme)); localStorage.setItem("compare", JSON.stringify(compare)); document.documentElement.dataset.theme = theme;
  }, [items, wish, recent, orders, theme, compare, ready]);

  // bag prices follow the live catalogue (price changes, flash sales); the backend re-checks them at checkout anyway
  useEffect(() => {
    if (!ready || !live.on) return;
    setItems(it => it.map(x => {
      const p = getProduct(x.id); if (!p) return x;
      const v = p.variants?.find(v => (v.color ?? "Original") === (x.color ?? "Original") && (v.size ?? null) === (x.size ?? null));
      const price = v?.price ?? p.price;
      return price === x.price ? x : { ...x, price };
    }));
  }, [ready]);

  // orders placed on the backend: pull the latest status that staff set in Supervision
  const ordersRef = useRef(orders); ordersRef.current = orders;
  useEffect(() => {
    if (!ready) return;
    let busy = false;
    const sync = async () => {
      if (busy || document.hidden) return; busy = true;
      if (userRef.current?.account) { await syncAccount(userRef.current); busy = false; return; }
      const list = ordersRef.current.filter(o => o.remote?.email).slice(0, 20);
      for (const o of list) {
        try { const srv = await storeApi(`/orders/${encodeURIComponent(o.id)}/lookup`, { email: o.remote.email }); setOrders(os => os.map(x => x.id === o.id ? { ...x, ...fromServer(x, srv) } : x)); } catch {}
      }
      busy = false;
    };
    sync(); const t = setInterval(sync, 20000); addEventListener("focus", sync);
    return () => { clearInterval(t); removeEventListener("focus", sync); };
  }, [ready, syncAccount]);

  const notify = m => { setToast(m); clearTimeout(notify.t); notify.t = setTimeout(() => setToast(""), 2200); };
  const add = useCallback((p, opts = {}, fromEl) => {
    const key = `${p.id}-${opts.color || ""}-${opts.size || ""}`;
    setItems(it => { const f = it.find(x => x.key === key); return f ? it.map(x => x.key === key ? { ...x, qty: x.qty + 1 } : x) : [...it, { key, id: p.id, name: p.name, price: p.price, img: p.img, color: opts.color, size: opts.size, filter: opts.filter, qty: 1 }]; });
    flyToBag(fromEl); notify(`${p.name} added to bag`);
  }, []);
  const setQty = (key, q) => setItems(it => q <= 0 ? it.filter(x => x.key !== key) : it.map(x => x.key === key ? { ...x, qty: q } : x));
  const toggleWish = id => setWish(w => { const has = w.includes(id); notify(has ? "Removed from wishlist" : "Saved to wishlist"); return has ? w.filter(x => x !== id) : [...w, id]; });
  const setFavCat = c => { setFavCatState(c); try { localStorage.setItem("favCat", JSON.stringify(c)); } catch {} };
  const view = id => setRecent(r => [id, ...r.filter(x => x !== id)].slice(0, 8));
  const placeOrder = info => { const o = { id: brand.orderPrefix + Date.now().toString().slice(-8), at: Date.now(), boost: 0, items, total: items.reduce((a, x) => a + x.qty * x.price, 0), ...(user?.account ? { acct: true } : {}), ...info }; setOrders(os => [o, ...os]); setItems([]); return o; };
  const updateOrder = (id, patch) => setOrders(os => os.map(o => o.id === id ? { ...o, ...(typeof patch === "function" ? patch(o) : patch) } : o));
  const toggleCompare = id => setCompare(c => { if (c.includes(id)) { notify("Removed from compare"); return c.filter(x => x !== id); } if (c.length >= 4) { notify("You can compare up to 4 products"); return c; } notify("Added to compare"); return [...c, id]; });
  const clearCart = () => setItems([]);
  const setUserSaved = v => { setUser(v); try { v ? localStorage.setItem("user", JSON.stringify(v)) : localStorage.removeItem("user"); } catch {} };
  /* login(user): a real account (from the backend, with account: true) or, offline, a demo sign-in kept in this browser */
  const login = u => {
    const v = { id: u.id, name: u.name, email: u.email, phone: u.phone || "", emailVerified: !!u.emailVerified, since: u.since || Date.now(), marketing: u.marketing, account: !!(u.account || (live.on && u.id)) };
    const fresh = v.account && !userRef.current?.account;
    setUserSaved(v); if (fresh) syncAccount(v, true);
    if (!u.silent) notify(`Welcome, ${v.name.split(" ")[0]}`);
  };
  const logout = () => {
    const was = userRef.current; setUserSaved(null);
    if (was?.account) { account.logout(); account.forget(); setWish([]); setOrders(os => os.filter(o => !o.acct)); wishSaved.current = null; }
    notify("Signed out");
  };
  const count = items.reduce((a, x) => a + x.qty, 0);
  const total = items.reduce((a, x) => a + x.qty * x.price, 0);

  const value = { items, add, setQty, count, total, open, setOpen, wish, toggleWish, recent, view, orders, placeOrder, updateOrder, compare, toggleCompare, clearCart, theme, setTheme, quick, setQuick, search, setSearch, notify, favCat, setFavCat, user, login, logout, ready };
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className={`cart-overlay ${open ? "show" : ""}`} onClick={() => setOpen(false)} />
      <aside className={`cart-drawer ${open ? "show" : ""}`} aria-hidden={!open}>
        <div className="sheet-handle" />
        <div className="cart-head"><h3>Your bag ({count})</h3><button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close"><Icon name="close" /></button></div>
        <div className="cart-list">
          {items.length === 0 && <div className="empty sm"><EmptyArt kind="bag" /><p>Your bag is empty.</p><Link href="/shop" className="btn btn-dark sm" onClick={() => setOpen(false)}>Keep shopping</Link></div>}
          {items.map(x => (
            <div key={x.key} className="cart-row">
              <img src={x.img} alt="" style={{ filter: x.filter }} />
              <div style={{ flex: 1 }}><b>{x.name}</b><div className="muted small">{[x.color, x.size].filter(Boolean).join(" · ")}</div><div className="muted">{inr(x.price)}</div>
                <div className="qty"><button onClick={() => setQty(x.key, x.qty - 1)} aria-label="Less"><Icon name="minus" size={14} /></button><span>{x.qty}</span><button onClick={() => setQty(x.key, x.qty + 1)} aria-label="More"><Icon name="plus" size={14} /></button></div></div>
            </div>
          ))}
        </div>
        <div className="cart-foot">
          <div className="cart-total"><span>Subtotal</span><b>{inr(total)}</b></div>
          <p className="muted small">Free delivery over {inr(brand.freeShipOver)} · 5% cashback on card payments</p>
          <div style={{ display: "flex", gap: 10 }}><Link href="/cart" className={`btn btn-outline full ${items.length ? "" : "disabled"}`} onClick={() => setOpen(false)}>View bag</Link><Link href={items.length ? "/checkout" : "#"} className={`btn btn-dark full ${items.length ? "" : "disabled"}`} onClick={() => setOpen(false)}>Checkout</Link></div>
        </div>
      </aside>
      <div className={`toast ${toast ? "show" : ""}`}><Icon name="check" size={16} /> {toast}</div>
    </Ctx.Provider>
  );
}

/* Small line illustrations for empty states */
export function EmptyArt({ kind = "bag" }) {
  return (
    <svg className="empty-art" viewBox="0 0 200 160" fill="none" strokeWidth="2" strokeLinecap="round">
      <circle cx="80" cy="80" r="60" style={{ fill: "var(--brand-1)" }} opacity=".12" /><circle cx="120" cy="80" r="60" style={{ fill: "var(--brand-2)" }} opacity=".12" />
      {kind === "bag" && <><path d="M65 60h70l-6 70H71z" stroke="var(--ink)" /><path d="M85 60V50a15 15 0 0 1 30 0v10" stroke="var(--ink)" /><path d="M88 100q12 10 24 0" stroke="var(--orange)" /></>}
      {kind === "heart" && <path d="M100 130s-40-24-40-55a22 22 0 0 1 40-13 22 22 0 0 1 40 13c0 31-40 55-40 55z" stroke="var(--ink)" />}
      {kind === "lost" && <><circle cx="100" cy="78" r="38" stroke="var(--ink)" /><path d="M128 106l24 24" stroke="var(--ink)" /><path d="M88 70h0M112 70h0" stroke="var(--ink)" strokeWidth="6" /><path d="M88 92q12-8 24 0" stroke="var(--orange)" /></>}
    </svg>
  );
}
