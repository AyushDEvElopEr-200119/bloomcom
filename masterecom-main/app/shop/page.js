import { title } from "@/lib/brand";
import { Suspense } from "react";
import ShopClient from "@/components/ShopClient";
export const metadata = { title: title("Shop all") };
export default function Page() { return <Suspense><ShopClient /></Suspense>; }
