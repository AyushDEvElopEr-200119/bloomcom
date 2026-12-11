import { Suspense } from "react";
import { Addresses } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("My addresses") };
export default function Page() { return <Suspense><Addresses /></Suspense>; }
