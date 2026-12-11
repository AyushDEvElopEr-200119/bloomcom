"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "./Store";
import Icon from "./Icon";
export default function BottomBar() {
  const path = usePathname(); const { setSearch, setOpen, count } = useStore();
  const L = ({ href, icon, label }) => <Link href={href} className={path === href || (href !== "/" && path.startsWith(href)) ? "on" : ""}><Icon name={icon} size={20} /><span>{label}</span></Link>;
  return (
    <nav className="bottom-bar">
      <L href="/" icon="home" label="Home" /><L href="/shop" icon="grid" label="Shop" />
      <button onClick={() => setSearch(true)}><Icon name="search" size={20} /><span>Search</span></button>
      <button onClick={() => setOpen(true)} className="bb-bag"><Icon name="bag" size={20} />{count > 0 && <i>{count}</i>}<span>Bag</span></button>
      <L href="/account" icon="user" label="Account" />
    </nav>
  );
}
