"use client";
import Link from "next/link";
import { useStore } from "./Store";
import { Carousel } from "./Marketing";
import { trending, newArrivals, bestSellers, recommended } from "@/lib/services/catalog";
const More = ({ href, children }) => <div className="wrap" style={{ marginTop: -24, marginBottom: 24 }}><Link href={href} className="link-btn">{children} →</Link></div>;
export function TrendingRail({ title = "What everyone's adding" }) { return <><Carousel eyebrow="TRENDING NOW" title={title} list={trending().slice(0, 10)} /><More href="/trending">See all trending</More></>; }
export function NewRail({ title = "New arrivals" }) { return <><Carousel eyebrow="JUST IN" title={title} list={newArrivals().slice(0, 10)} /><More href="/new-arrivals">See all new arrivals</More></>; }
export function BestRail({ title = "Best sellers" }) { return <><Carousel eyebrow="MOST LOVED" title={title} list={bestSellers().slice(0, 10)} /><More href="/best-sellers">See all best sellers</More></>; }
export function RecommendedRail({ title = "Recommended for you" }) {
  const { favCat, recent, ready } = useStore();
  if (!ready) return null;
  return <Carousel eyebrow={favCat ? `BECAUSE YOU LIKE ${favCat.toUpperCase()}` : "PICKED FOR YOU"} title={title} list={recommended(favCat, recent)} />;
}
