import { TrackOrder } from "@/components/account/Orders";
import { title } from "@/lib/brand";
export async function generateMetadata({ params }) { return { title: title(`Track · ${(await params).id}`) }; }
export default async function Page({ params }) { return <TrackOrder id={(await params).id} />; }
