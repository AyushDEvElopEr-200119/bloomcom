"use client";
import { brand } from "@/lib/brand";
import { site } from "@/lib/data/live";
const MEGA = ["Shop", "Categories"];
const DEFAULT_NAV = [["Shop", "/shop"], ["Categories", "/shop"], ["Deals", "/#deals"], ["Brands", "/brands"], ["Orders", "/account/orders"], ["Moments", "/#moments"]].map(([label, href]) => ({ label, href }));
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "./Logo";
import CartButton from "./CartButton";
import Icon from "./Icon";
import { useStore } from "./Store";
import { categories, products, inr } from "@/lib/products";

function ThemeToggle() {
  const { theme, setTheme } = useStore();
  const dark = theme === "dark";
  return <button className={`theme-toggle ${dark ? "dark" : ""}`} onClick={() => setTheme(dark ? "light" : "dark")} aria-label="Toggle dark mode">
    <span className="tt-knob"><Icon name={dark ? "moon" : "sun"} size={14} /></span></button>;
}

export default function Header() {
  const [hidden, setHidden] = useState(false);
  const [menu, setMenu] = useState(null);
  const [bar, setBar] = useState(true);
  useEffect(() => { setBar(sessionStorage.getItem("announce") !== "0"); }, []);
  const { setSearch, wish, user } = useStore();
  const path = usePathname();
  useEffect(() => setMenu(null), [path]);
  useEffect(() => {
    let last = 0;
    const on = () => { const y = scrollY; setHidden(y > last && y > 200); last = y; };
    addEventListener("scroll", on, { passive: true }); return () => removeEventListener("scroll", on);
  }, []);
  const mega = {
    Shop: (
      <div className="mega-grid">
        <div className="mega-col"><h5>Shop</h5><Link href="/shop">All products</Link><Link href="/new-arrivals">New arrivals</Link><Link href="/best-sellers">Best sellers</Link><Link href="/trending">Trending</Link><Link href="/brands">Brands</Link><Link href="/compare">Compare</Link><Link href="/account/orders">Track order</Link></div>
        {products.slice(0, 3).map(p => <Link key={p.id} href={`/product/${p.id}`} className="mega-prod"><img src={p.img} alt="" /><b>{p.name}</b><span>{inr(p.price)}</span></Link>)}
      </div>),
    Categories: (
      <div className="mega-cats">{categories.map(c => <Link key={c.name} href={`/category/${c.slug}`} className="mega-cat"><img src={c.img} alt="" /><span>{c.name}</span></Link>)}</div>),
  };
  const navLinks = site.nav?.header?.length ? site.nav.header : DEFAULT_NAV;
  return (<>
    {bar && brand.announcement !== "" && <div className={`announce ${hidden && !menu ? "hide" : ""}`} role="region" aria-label="Announcement"><span>{brand.announcement ?? <>Free delivery over ₹499 · 20% off your first order with <b>BLOOM20</b></>}</span><Link href="/account/coupons">See offers</Link><button aria-label="Dismiss announcement" onClick={() => { setBar(false); sessionStorage.setItem("announce", "0"); }}>×</button></div>}
    <header className={`nav-pill ${hidden && !menu ? "nav-hidden" : ""} ${menu ? "mega-open" : ""}`} onMouseLeave={() => setMenu(null)}>
      <div className="nav-row">
        <Link href="/" aria-label="Home"><Logo size={26} /></Link>
        <nav className="nav">
          {/* Supervision › Storefront › Navigation (header). "Shop" and "Categories" open the mega menus. */}
          {navLinks.map(({ label: l, href }) => MEGA.includes(l)
            ? <button key={l} className={`nav-link ${menu === l ? "on" : ""}`} onMouseEnter={() => setMenu(l)} onClick={() => setMenu(menu === l ? null : l)}>{l} <span className="chev">⌄</span></button>
            : <Link key={l + href} href={href} onMouseEnter={() => setMenu(null)}>{l}</Link>)}
        </nav>
        <div className="nav-actions">
          <ThemeToggle />
          <button className="icon-btn" aria-label="Search" onClick={() => setSearch(true)}><Icon name="search" size={16} /></button>
          <Link className="icon-btn hide-sm cart-btn-wrap" href="/wishlist" aria-label="Wishlist"><Icon name="heart" size={16} />{wish.length > 0 && <span className="badge">{wish.length}</span>}</Link>
          {user ? <Link className="icon-btn hide-sm" href="/account" aria-label={`Account: ${user.name}`}><span className="avatar-sm">{user.name[0].toUpperCase()}</span></Link>
            : <Link className="icon-btn hide-sm" href="/login" aria-label="Sign in"><Icon name="user" size={16} /></Link>}
          <CartButton />
        </div>
      </div>
      <div className="mega-menu">{menu && mega[menu]}</div>
    </header>
  </>);
}
