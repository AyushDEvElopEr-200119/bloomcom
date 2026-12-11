import { Suspense } from "react";
import { Notifications } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("Notifications") };
export default function Page() { return <Suspense><Notifications /></Suspense>; }
