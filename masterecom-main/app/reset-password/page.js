import { Suspense } from "react";
import { ResetPassword } from "@/components/AuthFlows";
import { title } from "@/lib/brand";
export const metadata = { title: title("Reset password") };
export default function Page() { return <Suspense><ResetPassword /></Suspense>; }
