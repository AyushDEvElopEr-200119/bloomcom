import { Suspense } from "react";
import { Processing } from "@/components/PaymentFlow";
import { title } from "@/lib/brand";
export const metadata = { title: title("Processing payment") };
export default function Page() { return <Suspense><Processing /></Suspense>; }
