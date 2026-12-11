"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "./Store";
import Icon from "./Icon";
import { getProduct } from "@/lib/products";
/* Floating tray that appears once products are added to compare. */
export default function CompareBar() {
  const { compare, toggleCompare } = useStore();
  const path = usePathname();
  const list = compare.map(getProduct).filter(Boolean);
  const show = list.length > 0 && path !== "/compare" && !path.startsWith("/checkout");
  return (
    <div className={`cmp-bar ${show ? "show" : ""}`} aria-hidden={!show}>
      <span className="row" style={{ gap: 0, paddingLeft: 10 }}>{list.map(p => <img key={p.id} src={p.img} alt={p.name} />)}</span>
      <b>{list.length} to compare</b>
      <button className="icon-btn" style={{ color: "inherit", borderColor: "transparent" }} onClick={() => list.forEach(p => toggleCompare(p.id))} aria-label="Clear compare"><Icon name="close" size={14} /></button>
      <Link href="/compare" className="btn sm">Compare now</Link>
    </div>
  );
}
