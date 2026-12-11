import { OrderDetail } from "@/components/account/Orders";
import { title } from "@/lib/brand";
export async function generateMetadata({ params }) { return { title: title(`Order ${(await params).id}`) }; }
export default async function Page({ params }) { return <OrderDetail id={(await params).id} />; }
