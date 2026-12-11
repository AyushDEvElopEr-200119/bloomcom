import Link from "next/link";
import { PageHead } from "@/components/ui";
import { FaqBrowser } from "@/components/InfoPages";
import { title } from "@/lib/brand";
export const metadata = { title: title("FAQ") };
export default function Page() {
  return (
    <main className="wrap page">
      <PageHead eyebrow="HELP CENTRE" title="Frequently asked questions" crumbs={[["Home", "/"], ["FAQ"]]} actions={<Link href="/contact" className="btn btn-dark sm">Contact us</Link>} />
      <FaqBrowser />
    </main>
  );
}
