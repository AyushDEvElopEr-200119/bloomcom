import Listing from "@/components/Listing";
import { title } from "@/lib/brand";
export const metadata = { title: title("Best sellers") };
export default function Page() {
  return <Listing preset="best" eyebrow="MOST LOVED" title="Best sellers" sub="Our most-ordered products" initialSort="best" crumbs={[["Home", "/"], ["Shop", "/shop"], ["Best sellers"]]} />;
}
