import { title } from "@/lib/brand";
import { Suspense } from "react";
import Auth from "@/components/Auth";
export const metadata = { title: title("Sign in") };
export default function Page() { return <Suspense><Auth /></Suspense>; }
