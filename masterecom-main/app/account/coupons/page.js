import { Suspense } from "react";
import { Coupons } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("Coupons") };
export default function Page() { return <Suspense><Coupons /></Suspense>; }
