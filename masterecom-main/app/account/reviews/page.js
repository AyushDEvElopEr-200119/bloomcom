import { Suspense } from "react";
import { Reviews } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("My reviews") };
export default function Page() { return <Suspense><Reviews /></Suspense>; }
