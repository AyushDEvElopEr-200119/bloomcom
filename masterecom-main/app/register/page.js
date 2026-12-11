import { Suspense } from "react";
import Auth from "@/components/Auth";
import { title } from "@/lib/brand";
export const metadata = { title: title("Create account") };
export default function Page() { return <Suspense><Auth defaultMode="signup" /></Suspense>; }
