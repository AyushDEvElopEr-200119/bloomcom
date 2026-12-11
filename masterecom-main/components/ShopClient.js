"use client";
import { useSearchParams } from "next/navigation";
import Listing from "./Listing";
/* /shop keeps its URL contract: ?cat=<category name>&sort=new|low|… */
export default function ShopClient() {
  const sp = useSearchParams();
  const cat = sp.get("cat"), sort = sp.get("sort");
  return <Listing title={cat || "All products"} initialCats={cat ? [cat] : []} initialSort={sort === "low" ? "low" : sort === "new" ? "new" : "pop"} initialMax={sort === "low" ? 2000 : undefined} />;
}
