import { title } from "@/lib/brand";
import { Suspense } from "react";
import Success from "@/components/Success";
export const metadata = { title: title("Order placed") };
export default function Page() { return <Suspense><Success /></Suspense>; }
