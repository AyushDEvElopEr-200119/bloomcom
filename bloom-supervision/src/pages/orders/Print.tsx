import { useEffect, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { useGetQuery } from "@/app/api";
import { Button, ErrorState, Spinner } from "@/components/ui";
import { BloomMark } from "@/components/layout/BloomMark";
import { PAY_LABEL } from "@/lib/constants";
import { date, inr } from "@/lib/format";

/* Printable documents (opened in a new tab, outside the app shell). Always printed on white. */
function Sheet({ children, ready }: { children: ReactNode; ready: boolean }) {
  useEffect(() => { document.documentElement.classList.remove("dark"); }, []);
  return (
    <div className="min-h-full bg-neutral-100 py-6 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[800px] justify-end gap-2 px-4"><Button onClick={() => window.close()}>Close</Button><Button variant="primary" disabled={!ready} onClick={() => window.print()}>Print</Button></div>
      <div className="mx-auto max-w-[800px] bg-white p-10 text-[13px] text-black shadow print:max-w-none print:p-0 print:shadow-none">{children}</div>
    </div>
  );
}
const useOrder = () => { const { id } = useParams(); return useGetQuery({ path: `/orders/${id}` }); };
const useStore = () => useGetQuery({ path: "/settings/general" });

export function InvoicePrint() {
  const { data: o, error } = useOrder(); const { data: s } = useStore();
  if (error) return <ErrorState error={error} />; if (!o || !s) return <div className="grid h-full place-items-center"><Spinner /></div>;
  const taxable = o.total - o.tax; const intra = !!o.intraState; // decided by the API from the store's GSTIN state
  return (
    <Sheet ready>
      <div className="flex items-start justify-between border-b border-black/15 pb-5">
        <div className="flex items-center gap-3"><BloomMark className="size-10" /><div><p className="text-xl font-extrabold">{s.storeName}</p><p className="text-neutral-600">{s.legalName}<br />{s.address}<br />GSTIN {s.gstin}</p></div></div>
        <div className="text-right"><p className="text-2xl font-extrabold">Tax invoice</p><p>{o.invoice?.number ?? "Not issued yet"}</p><p className="text-neutral-600">Date {date(o.invoice?.createdAt ?? o.placedAt)}<br />Order {o.number}</p></div>
      </div>
      <div className="grid grid-cols-2 gap-6 py-5">
        <div><p className="mb-1 text-[11px] font-bold uppercase text-neutral-500">Bill & ship to</p><p><b>{o.address.name}</b><br />{o.address.line}<br />{o.address.city}, {o.address.state} {o.address.pin}<br />{o.address.phone}</p></div>
        <div><p className="mb-1 text-[11px] font-bold uppercase text-neutral-500">Payment</p><p>{PAY_LABEL[o.paymentMethod]} · {o.paymentStatus.replace("_", " ")}<br />Place of supply: {o.address.state}</p></div>
      </div>
      <table className="w-full border-collapse"><thead><tr className="border-y border-black/15 text-left text-[11px] uppercase text-neutral-500"><th className="py-2">Item</th><th className="py-2">SKU</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Amount</th></tr></thead>
        <tbody>{o.items.map((i: any) => <tr key={i.id} className="border-b border-black/10"><td className="py-2">{i.name}<span className="block text-neutral-500">{i.options}</span></td><td className="py-2 font-mono text-xs">{i.sku}</td><td className="py-2 text-right">{inr(i.price)}</td><td className="py-2 text-right">{i.qty}</td><td className="py-2 text-right">{inr(i.price * i.qty)}</td></tr>)}</tbody></table>
      <div className="ml-auto mt-4 w-72 space-y-1">
        {[["Subtotal", inr(o.subtotal)], o.discount ? ["Discount", `−${inr(o.discount)}`] : null, o.pointsUsed ? ["Points redeemed", `−${inr(o.pointsUsed)}`] : null, ["Shipping", inr(o.shippingFee)], o.codFee ? ["COD fee", inr(o.codFee)] : null, ["Taxable value", inr(taxable)], ...(intra ? [["CGST", inr(o.tax / 2)], ["SGST", inr(o.tax / 2)]] : [["IGST", inr(o.tax)]])].filter(Boolean).map(r => <div key={r![0]} className="flex justify-between"><span className="text-neutral-600">{r![0]}</span><span>{r![1]}</span></div>)}
        <div className="flex justify-between border-t border-black/20 pt-2 text-base font-extrabold"><span>Total</span><span>{inr(o.total)}</span></div>
      </div>
      <p className="mt-10 text-[11px] text-neutral-500">Prices include GST. This is a computer-generated invoice and needs no signature. Questions? {s.email} · {s.phone}</p>
    </Sheet>
  );
}

export function LabelPrint() {
  const { data: o, error } = useOrder(); const { data: s } = useStore();
  if (error) return <ErrorState error={error} />; if (!o || !s) return <div className="grid h-full place-items-center"><Spinner /></div>;
  const sh = o.shipments.find((x: any) => x.type === "forward");
  if (!sh) return <Sheet ready={false}><p>No shipment yet: pack the order first.</p></Sheet>;
  return (
    <Sheet ready>
      <div className="mx-auto w-[420px] border-2 border-black">
        <div className="flex items-center justify-between border-b-2 border-black p-3"><b className="text-lg">{sh.courier?.name}</b><span className="rounded border-2 border-black px-2 py-0.5 text-lg font-extrabold">{o.paymentMethod === "cod" ? `COD ${inr(o.total)}` : "PREPAID"}</span></div>
        <div className="border-b-2 border-black p-3 text-center">
          <svg viewBox="0 0 300 60" className="mx-auto h-16 w-full" aria-label={`Barcode ${sh.awb}`}>{sh.awb.split("").flatMap((c: string, i: number) => { const v = c.charCodeAt(0); return [0, 1, 2].map(k => <rect key={`${i}-${k}`} x={i * 22 + k * 7 + 4} y={0} width={(v >> k) % 2 ? 3 : 1.5} height={60} fill="#000" />); })}</svg>
          <p className="font-mono text-lg font-bold tracking-widest">{sh.awb}</p>
        </div>
        <div className="border-b-2 border-black p-3"><p className="text-[11px] font-bold uppercase">Deliver to</p><p className="text-base"><b>{o.address.name}</b><br />{o.address.line}<br />{o.address.city}, {o.address.state}<br /><b className="text-xl">{o.address.pin}</b> · {o.address.phone}</p></div>
        <div className="grid grid-cols-2 border-b-2 border-black text-xs"><div className="border-r-2 border-black p-3"><b>Order</b><br />{o.number}<br />{date(o.placedAt)}</div><div className="p-3"><b>Weight</b><br />{(sh.weightGrams / 1000).toFixed(2)} kg · {sh.boxes} box</div></div>
        <div className="p-3 text-xs"><p className="font-bold uppercase">Return to</p><p>{s.storeName} ({o.warehouse?.name ?? "Warehouse"})<br />{o.warehouse ? `${o.warehouse.address}, ${o.warehouse.city} ${o.warehouse.pin}` : s.address}</p></div>
      </div>
      <p className="no-print mt-4 text-center text-xs text-neutral-500">Demo label: the courier isn't connected, so this AWB isn't registered with them and the barcode is illustrative.</p>
    </Sheet>
  );
}

export function PicklistPrint() {
  const { data, error } = useGetQuery({ path: "/orders/board", params: { stages: "picking" } });
  if (error) return <ErrorState error={error} />; if (!data) return <div className="grid h-full place-items-center"><Spinner /></div>;
  const orders = data.stages[0].orders;
  return (
    <Sheet ready>
      <h1 className="text-xl font-extrabold">Pick list · {new Date().toLocaleString("en-IN")}</h1>
      <p className="mb-4 text-neutral-600">{orders.length} orders</p>
      {orders.map((o: any) => (
        <div key={o.id} className="mb-4 break-inside-avoid border-b border-black/15 pb-3">
          <p className="font-bold">{o.number} · {o.customer?.name ?? "Guest"} {o.deliveryOption === "Express" && "· EXPRESS"}</p>
          <table className="mt-1 w-full"><tbody>{o.lines.map((l: any) => <tr key={l.id}><td className="w-6">☐</td><td className="w-40 font-mono text-xs">{l.sku}</td><td>{l.name} <span className="text-neutral-500">{l.options}</span></td><td className="text-right font-bold">×{l.qty}</td></tr>)}</tbody></table>
        </div>
      ))}
    </Sheet>
  );
}
