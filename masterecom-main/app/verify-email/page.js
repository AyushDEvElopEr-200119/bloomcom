import { Suspense } from "react";
import { VerifyEmail } from "@/components/AuthFlows";
import { title } from "@/lib/brand";
export const metadata = { title: title("Verify email") };
export default function Page() { return <Suspense><VerifyEmail /></Suspense>; }
