import Listing from "@/components/Listing";
import { title } from "@/lib/brand";
export const metadata = { title: title("New arrivals") };
export default function Page() {
  return <Listing preset="new" eyebrow="JUST IN" title="New arrivals" sub="Fresh drops from the last few weeks" initialSort="new" crumbs={[["Home", "/"], ["Shop", "/shop"], ["New arrivals"]]} />;
}
