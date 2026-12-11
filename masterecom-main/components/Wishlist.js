"use client";
import Link from "next/link";
import { useStore, EmptyArt } from "./Store";
import ProductCard from "./ProductCard";
import { getProduct } from "@/lib/products";
export default function Wishlist() {
  const { wish } = useStore();
  const list = wish.map(getProduct).filter(Boolean);
  return (
    <main className="wrap shop-page">
      <span className="eyebrow"><i className="odot" />SAVED</span><h1 className="mega sm">Your wishlist</h1>
      {!list.length ? <div className="empty"><EmptyArt kind="heart" /><h2>Nothing saved yet</h2><p className="muted">Tap the heart on any product to save it here.</p><Link href="/shop" className="btn btn-dark">Keep shopping</Link></div>
        : <div className="shop-grid grid">{list.map((p, i) => <div key={p.id} className="pop-in" style={{ animationDelay: `${i * 60}ms` }}><ProductCard p={p} /></div>)}</div>}
    </main>
  );
}
