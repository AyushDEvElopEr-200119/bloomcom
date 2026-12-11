import Link from "next/link";
import { EmptyArt } from "@/components/Store";
export default function NotFound() {
  return <main className="wrap empty page-empty"><EmptyArt kind="lost" /><h1 className="mega">404</h1><h2>This page wandered off</h2><p className="muted">The page you’re looking for doesn’t exist or has moved.</p><Link href="/shop" className="btn btn-dark">Keep shopping</Link></main>;
}
