import { Suspense } from "react";
import { VerifyOtp } from "@/components/AuthFlows";
import { title } from "@/lib/brand";
export const metadata = { title: title("Verify code") };
export default function Page() { return <Suspense><VerifyOtp /></Suspense>; }
