import { Suspense } from "react";
import { Failure } from "@/components/PaymentFlow";
import { title } from "@/lib/brand";
export const metadata = { title: title("Payment failed") };
export default function Page() { return <Suspense><Failure /></Suspense>; }
