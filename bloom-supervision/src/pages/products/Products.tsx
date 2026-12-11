import { useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileUp, Plus, Star } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { download, useAction, useCan, useToast } from "@/app/hooks";
import { Badge, Button, Card, Field, Modal, Notice, PageHeader, Textarea } from "@/components/ui";
import { DataTable } from "@/components/data/DataTable";
import { dateTime, inr } from "@/lib/format";

export function ProductsList({ featured }: { featured?: boolean }) {
  const can = useCan(); const [run] = useAction(); const manage = can("products:manage");
  const { data: cats } = useGetQuery({ path: "/categories" }); const { data: brands } = useGetQuery({ path: "/brands", params: { pageSize: 200 } });
  const bulk = (action: string, label: string, confirm?: string) => ({ label, danger: action === "delete", confirm, run: (ids: (number | string)[]) => run({ path: "/products/bulk", body: { ids, action } }, (r: any) => `${label}: ${r.done} product(s)${r.skipped?.length ? `. Skipped ${r.skipped.length} with orders.` : ""}`) });
  return (
    <>
      <PageHeader title={featured ? "Featured products" : "Products"} subtitle={featured ? "Products shown in the homepage's featured rails." : "Your catalogue, synced from the same data as the store."}
        actions={manage && <><Button to="/products/import" icon={<FileUp className="size-4" />}>Import</Button><Button to="/products/new" variant="primary" icon={<Plus className="size-4" />}>Add product</Button></>} />
      <DataTable path="/products" defaultSort="createdAt" rowHref={p => `/products/${p.id}`} exportPath="/products/export" exportName="bloom-products.csv" searchPlaceholder="Product name, SKU or brand"
        baseParams={featured ? { featured: "true" } : undefined}
        tabs={featured ? undefined : [{ key: "all", label: "All" }, { key: "published", label: "Published", params: { status: "published" } }, { key: "draft", label: "Drafts", params: { status: "draft" } }, { key: "archived", label: "Archived", params: { status: "archived" } }]}
        filters={[
          { key: "categoryId", label: "Category", type: "select", options: (cats?.tree ?? []).map((c: any) => ({ value: c.id, label: c.name })) },
          { key: "brandId", label: "Brand", type: "select", options: (brands?.data ?? []).map((b: any) => ({ value: b.id, label: b.name })) },
        ]}
        bulkActions={manage ? [bulk("publish", "Publish"), bulk("draft", "Move to drafts"), bulk("archive", "Archive"), bulk("feature", "Feature"), bulk("unfeature", "Unfeature"), bulk("delete", "Delete", "Delete {n} product(s)? Products with orders are skipped. This can't be undone.")] : undefined}
        columns={[
          { key: "name", label: "Product", sort: "name", render: p => <span className="flex items-center gap-3">{p.image ? <img src={p.image} alt="" className="size-10 rounded-lg object-cover" /> : <span className="size-10 rounded-lg bg-surface-2" />}<span><Link to={`/products/${p.id}`} className="font-semibold hover:text-brand">{p.name}</Link>{p.featured && <Star className="ml-1 inline size-3.5 fill-amber-400 text-amber-400" aria-label="Featured" />}<span className="block text-xs text-muted">{p.variantCount} variant(s)</span></span></span> },
          { key: "status", label: "Status", render: p => <Badge status={p.status} /> },
          { key: "stock", label: "Stock", align: "right", render: p => <span className={p.stock <= 0 ? "font-semibold text-red-600" : p.stock < 10 ? "font-semibold text-amber-600" : ""}>{p.stock <= 0 ? "Out of stock" : p.stock}</span> },
          { key: "category", label: "Category", render: p => p.category?.name ?? "–", value: p => p.category?.name },
          { key: "brand", label: "Brand", render: p => p.brand?.name ?? "–", value: p => p.brand?.name },
          { key: "price", label: "Price", sort: "price", align: "right", render: p => <span>{inr(p.price)}{p.mrp > p.price && <span className="block text-xs text-muted line-through">{inr(p.mrp)}</span>}</span> },
          { key: "rating", label: "Rating", align: "right", render: p => (p.rating ? `${p.rating}★` : "–"), defaultHidden: true },
          { key: "updatedAt", label: "Updated", sort: "updatedAt", render: p => <span className="text-muted">{dateTime(p.updatedAt)}</span>, defaultHidden: true },
        ]} />
    </>
  );
}

/* CSV import: parse in the browser, send rows to the API, show per-row errors. */
const parseCsv = (text: string) => {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(Boolean)); if (!head) return [];
  const keys = head.map(h => h.trim().toLowerCase());
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
};
const SAMPLE = "name,sku,price,mrp,category,brand,stock,status\nCotton Tote Bag,BL-TOTE-001,699,999,Fashion,Threadline,40,draft";

export function ProductImport() {
  const [text, setText] = useState(""); const [result, setResult] = useState<any>(null); const [run, { isLoading }] = useAction(); const toast = useToast();
  const rows = text ? parseCsv(text) : [];
  return (
    <>
      <PageHeader title="Import & export products" subtitle="Bulk-create products from a CSV file, or download the catalogue." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Import from CSV" className="lg:col-span-2">
          <Notice>Columns: <b>name, sku, price</b> (required), mrp, category, brand, stock, status. An existing SKU updates that product's price and MRP. New products start as drafts unless status is “published”.</Notice>
          <div className="mt-4 flex flex-wrap gap-2">
            <label className="inline-flex"><span className="sr-only">Choose CSV file</span><input type="file" accept=".csv,text/csv" onChange={async e => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setResult(null); } }} className="text-sm file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-1.5 file:font-semibold" /></label>
            <Button size="sm" variant="ghost" onClick={() => { setText(SAMPLE); setResult(null); }}>Use a sample row</Button>
          </div>
          <Field label="CSV content" className="mt-4" hint={rows.length ? `${rows.length} row(s) ready` : "Or paste CSV here"}><Textarea rows={8} className="font-mono text-xs" value={text} onChange={e => { setText(e.target.value); setResult(null); }} /></Field>
          <Button variant="primary" className="mt-3" loading={isLoading} disabled={!rows.length} onClick={async () => { if (rows.length > 1000) return toast.error("Up to 1,000 rows at a time"); const r = await run({ path: "/products/import", body: { rows } }, r => `Imported: ${r.created} created, ${r.updated} updated`); if (r) setResult(r); }}>Import {rows.length || ""} row(s)</Button>
          {result && (
            <div className="mt-4 rounded-lg border border-line p-3 text-sm">
              <p><b>{result.created}</b> created · <b>{result.updated}</b> updated · <b>{result.errors.length}</b> skipped</p>
              {result.errors.length > 0 && <ul className="mt-2 list-disc pl-5 text-red-600">{result.errors.map((e: any) => <li key={e.row}>Row {e.row}: {e.error}</li>)}</ul>}
              <Link to="/products?tab=draft" className="mt-2 inline-block font-semibold text-brand">See drafts</Link>
            </div>
          )}
        </Card>
        <Card title="Export">
          <p className="text-sm text-muted">One row per variant with price, cost and available stock.</p>
          <Button className="mt-3" icon={<Download className="size-4" />} onClick={() => download("/products/export", undefined, "bloom-products.csv").catch(() => toast.error("Export failed"))}>Download products CSV</Button>
          <Button className="mt-2" icon={<Download className="size-4" />} onClick={() => download("/inventory/stock/export", undefined, "bloom-stock.csv").catch(() => toast.error("Export failed"))}>Download stock CSV</Button>
        </Card>
      </div>
    </>
  );
}

export function Reviews() {
  const can = useCan(); const [run] = useAction(); const manage = can("products:manage");
  const [reply, setReply] = useState<{ id: number; text: string } | null>(null);
  return (
    <>
      <PageHeader title="Product reviews" subtitle="Approve reviews before they appear on the store, and reply publicly." />
      <DataTable path="/reviews" defaultSort="createdAt" searchPlaceholder="Search review text or product"
        tabs={[{ key: "pending", label: "Pending", params: { status: "pending" } }, { key: "approved", label: "Approved", params: { status: "approved" } }, { key: "rejected", label: "Rejected", params: { status: "rejected" } }, { key: "all", label: "All" }]}
        filters={[{ key: "rating", label: "Rating", type: "select", options: ["5", "4", "3", "2", "1"].map(v => ({ value: v, label: `${v} stars` })) }]}
        bulkActions={manage ? [{ label: "Approve", run: ids => run({ path: "/reviews/bulk", body: { ids, status: "approved" } }, "Reviews approved") }, { label: "Reject", run: ids => run({ path: "/reviews/bulk", body: { ids, status: "rejected" } }, "Reviews rejected") }] : undefined}
        columns={[
          { key: "rating", label: "Rating", sort: "rating", render: r => <span className="font-bold text-amber-500" aria-label={`${r.rating} stars`}>{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></span> },
          { key: "title", label: "Review", render: r => <span className="block max-w-md"><b>{r.title}</b><span className="block text-[13px] text-muted">{r.body}</span>{r.reply && <span className="mt-1 block text-xs text-brand">Reply: {r.reply}</span>}</span> },
          { key: "product", label: "Product", render: r => <Link to={`/products/${r.product.id}`} className="hover:text-brand">{r.product.name}</Link>, value: r => r.product.name },
          { key: "customer", label: "By", render: r => r.customer?.name ?? "Guest", value: r => r.customer?.name },
          { key: "status", label: "Status", render: r => <Badge status={r.status} /> },
          { key: "createdAt", label: "Date", sort: "createdAt", render: r => <span className="text-muted">{dateTime(r.createdAt)}</span> },
          ...(manage ? [{ key: "_a", label: "", hideable: false, render: (r: any) => <span className="flex gap-1">{r.status !== "approved" && <Button size="sm" onClick={() => run({ path: `/reviews/${r.id}`, method: "PATCH", body: { status: "approved" } }, "Approved")}>Approve</Button>}{r.status !== "rejected" && <Button size="sm" variant="ghost" onClick={() => run({ path: `/reviews/${r.id}`, method: "PATCH", body: { status: "rejected" } }, "Rejected")}>Reject</Button>}<Button size="sm" variant="ghost" onClick={() => setReply({ id: r.id, text: r.reply ?? "" })}>Reply</Button></span> }] : []),
        ]} />
      <Modal open={!!reply} onClose={() => setReply(null)} title="Public reply" size="sm" footer={<><Button onClick={() => setReply(null)}>Cancel</Button><Button variant="primary" onClick={async () => { if (reply && await run({ path: `/reviews/${reply.id}`, method: "PATCH", body: { reply: reply.text.trim() || null } }, "Reply saved")) setReply(null); }}>Save reply</Button></>}>
        <Field label="Reply shown under the review"><Textarea value={reply?.text ?? ""} onChange={e => reply && setReply({ ...reply, text: e.target.value })} maxLength={1000} /></Field>
      </Modal>
    </>
  );
}
