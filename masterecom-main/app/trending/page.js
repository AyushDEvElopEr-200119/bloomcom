import Listing from "@/components/Listing";
import { title } from "@/lib/brand";
export const metadata = { title: title("Trending now") };
export default function Page() {
  return <Listing preset="trending" eyebrow="TRENDING" title="Trending now" sub="What shoppers are loving this week" initialSort="pop" crumbs={[["Home", "/"], ["Shop", "/shop"], ["Trending now"]]} />;
}
