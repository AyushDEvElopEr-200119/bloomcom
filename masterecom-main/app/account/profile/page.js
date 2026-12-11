import { Suspense } from "react";
import { Profile } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("My profile") };
export default function Page() { return <Suspense><Profile /></Suspense>; }
