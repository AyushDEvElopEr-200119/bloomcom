import { CancelOrder } from "@/components/account/Orders";
import { title } from "@/lib/brand";
export async function generateMetadata({ params }) { return { title: title(`Cancel · ${(await params).id}`) }; }
export default async function Page({ params }) { return <CancelOrder id={(await params).id} />; }
