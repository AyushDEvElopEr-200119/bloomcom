import { Suspense } from "react";
import { Refunds } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("Returns & refunds") };
export default function Page() { return <Suspense><Refunds /></Suspense>; }
