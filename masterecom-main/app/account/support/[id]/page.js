import { TicketDetail } from "@/components/account/Pages";
import { title } from "@/lib/brand";
export const metadata = { title: title("Support ticket") };
export default async function Page({ params }) { return <TicketDetail id={(await params).id} />; }
