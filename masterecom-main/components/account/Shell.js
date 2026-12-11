"use client";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useStore } from "../Store";
import Icon from "../Icon";
import { useDb } from "@/lib/services/account";

export const NAV = [
  ["/account", "Overview", "home"],
  ["/account/orders", "My orders", "box"],
  ["/account/refunds", "Returns & refunds", "return"],
  ["/account/profile", "My profile", "user"],
  ["/account/addresses", "Addresses", "pin"],
  ["/wishlist", "Wishlist", "heart"],
  ["/account/reviews", "My reviews", "star"],
  ["/account/coupons", "Coupons", "party"],
  ["/account/points", "Bloom points", "card"],
  ["/account/notifications", "Notifications", "sound"],
  ["/account/support", "Support tickets", "search"],
];

/* Side navigation + sign-in guard for every /account page. */
export default function AccountShell({ children }) {
  const { user, ready, logout } = useStore();
  const router = useRouter(); const path = usePathname();
  const unread = (useDb("notifications") || []).filter(n => !n.read).length;
  useEffect(() => { if (ready && !user) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [ready, user, path]); // eslint-disable-line
  if (!ready || !user) return <main className="wrap account" />;
  const on = href => href === "/account" ? path === href : path.startsWith(href);
  return (
    <main className="wrap account page">
      <div className="acc-layout">
        <nav className="acc-nav" aria-label="Account">
          <div className="acc-user"><div className="avatar">{user.name[0].toUpperCase()}</div><div style={{ minWidth: 0 }}><b>{user.name}</b><p className="muted small" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</p></div></div>
          {NAV.map(([href, label, icon]) => <Link key={href} href={href} className={on(href) ? "on" : ""} aria-current={on(href) ? "page" : undefined}><Icon name={icon} size={18} />{label}{href.endsWith("notifications") && unread > 0 && <span className="n">{unread}</span>}</Link>)}
          <hr />
          <button onClick={() => { router.replace("/"); setTimeout(logout, 60); }}><Icon name="left" size={18} /> Sign out</button>
        </nav>
        <div style={{ minWidth: 0 }}>{children}</div>
      </div>
    </main>
  );
}
