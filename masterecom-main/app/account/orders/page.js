import { OrderList } from "@/components/account/Orders";
import { title } from "@/lib/brand";
export const metadata = { title: title("My orders") };
export default function Page() { return <OrderList />; }
