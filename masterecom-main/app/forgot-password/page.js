import { Suspense } from "react";
import { ForgotPassword } from "@/components/AuthFlows";
import { title } from "@/lib/brand";
export const metadata = { title: title("Forgot password") };
export default function Page() { return <Suspense><ForgotPassword /></Suspense>; }
