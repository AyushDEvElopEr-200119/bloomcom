import { PageHead } from "@/components/ui";
import { ContactForm, ContactCards } from "@/components/InfoPages";
import { title } from "@/lib/brand";
export const metadata = { title: title("Contact us") };
export default function Page() {
  return (
    <main className="wrap page">
      <PageHead eyebrow="CONTACT" title="We're here to help" sub="Questions about an order, a product or your account? Write to us and we'll reply within a day." crumbs={[["Home", "/"], ["Contact us"]]} />
      <div className="co-grid"><ContactForm /><ContactCards /></div>
    </main>
  );
}
