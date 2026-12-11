import { Suspense } from "react";
import { Support } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("Support tickets") };
export default function Page() { return <Suspense><Support /></Suspense>; }
