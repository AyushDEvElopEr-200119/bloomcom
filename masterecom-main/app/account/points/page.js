import { Suspense } from "react";
import { Points } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("Bloom points") };
export default function Page() { return <Suspense><Points /></Suspense>; }
