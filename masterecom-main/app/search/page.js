import { Suspense } from "react";
import SearchPage from "@/components/SearchPage";
import { title } from "@/lib/brand";
export const metadata = { title: title("Search") };
export default function Page() { return <Suspense><SearchPage /></Suspense>; }
