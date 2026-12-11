import { ReturnRequest } from "@/components/account/Orders";
import { title } from "@/lib/brand";
export async function generateMetadata({ params }) { return { title: title(`Return · ${(await params).id}`) }; }
export default async function Page({ params }) { return <ReturnRequest id={(await params).id} type="return" />; }
