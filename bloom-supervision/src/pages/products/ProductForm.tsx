import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Trash2, Wand2 } from "lucide-react";
import { errorOf, useGetQuery, useSendMutation } from "@/app/api";
import { uploadImage, useCan, useToast } from "@/app/hooks";
import { Badge, Button, Card, ConfirmDialog, ErrorState, Field, IconButton, Input, Notice, PageHeader, Select, Skeleton, Textarea, Toggle } from "@/components/ui";
import { inr } from "@/lib/format";

type Variant = { id?: number; sku: string; title: string; options: Record<string, string>; price: string; stock: string; lowStockAt: string; barcode: string; available?: number };
type Img = { url: string; alt: string };
const slugify = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const empty = { name: "", slug: "", description: "", status: "draft", categoryId: "", brandId: "", vendorId: "", price: "", mrp: "", costPrice: "", taxRate: "18", hsn: "", badge: "", featured: false, weightGrams: "500", tags: "", seoTitle: "", seoDesc: "" };

export default function ProductForm() {
  const { id } = useParams(); const isNew = !id; const nav = useNavigate(); const toast = useToast(); const can = useCan();
  const { data: p, isLoading, error } = useGetQuery({ path: `/products/${id}` }, { skip: isNew });
  const { data: cats } = useGetQuery({ path: "/categories" });
  const { data: brands } = useGetQuery({ path: "/brands", params: { pageSize: 200 } });
  const { data: vendors } = useGetQuery({ path: "/vendors", params: { pageSize: 200, status: "approved" } });
  const [send, { isLoading: saving }] = useSendMutation();

  const [f, setF] = useState<typeof empty>(empty); const [slugTouched, setSlugTouched] = useState(false);
  const [images, setImages] = useState<Img[]>([]); const [imgUrl, setImgUrl] = useState(""); const [uploading, setUploading] = useState(false);
  const [variants, setVariants] = useState<Variant[]>([{ sku: "", title: "Default", options: {}, price: "", stock: "0", lowStockAt: "5", barcode: "" }]);
  const [optionDefs, setOptionDefs] = useState<{ name: string; values: string }[]>([]);
  const [specs, setSpecs] = useState<[string, string][]>([]);
  const [errs, setErrs] = useState<Record<string, string>>({}); const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!p) return;
    setF({ name: p.name, slug: p.slug, description: p.description, status: p.status, categoryId: p.categoryId ? String(p.categoryId) : "", brandId: p.brandId ? String(p.brandId) : "", vendorId: p.vendorId ? String(p.vendorId) : "", price: String(p.price), mrp: String(p.mrp), costPrice: String(p.costPrice || ""), taxRate: String(p.taxRate), hsn: p.hsn ?? "", badge: p.badge ?? "", featured: p.featured, weightGrams: String(p.weightGrams), tags: p.tags.join(", "), seoTitle: p.seoTitle ?? "", seoDesc: p.seoDesc ?? "" });
    setSlugTouched(true); setImages(p.images.map((i: any) => ({ url: i.url, alt: i.alt ?? "" }))); setSpecs(p.specs);
    setVariants(p.variants.map((v: any) => ({ id: v.id, sku: v.sku, title: v.title, options: v.options, price: v.price ? String(v.price) : "", stock: "", lowStockAt: String(v.lowStockAt), barcode: v.barcode ?? "", available: v.available })));
    const names = [...new Set(p.variants.flatMap((v: any) => Object.keys(v.options)))] as string[];
    setOptionDefs(names.map(n => ({ name: n, values: [...new Set(p.variants.map((v: any) => v.options[n]).filter(Boolean))].join(", ") })));
  }, [p]);

  const set = (k: keyof typeof empty, v: string | boolean) => { setF(x => ({ ...x, [k]: v, ...(k === "name" && !slugTouched ? { slug: slugify(String(v)) } : {}) })); setErrs(e => ({ ...e, [k]: "" })); };
  const catOptions = useMemo(() => (cats?.tree ?? []).flatMap((c: any) => [{ value: c.id, label: c.name }, ...c.children.map((s: any) => ({ value: s.id, label: `${c.name} › ${s.name}` }))]), [cats]);

  const generate = () => {
    const defs = optionDefs.map(o => ({ name: o.name.trim(), values: o.values.split(",").map(s => s.trim()).filter(Boolean) })).filter(o => o.name && o.values.length);
    if (!defs.length) return toast.error("Add an option first", "For example Colour: Red, Blue");
    const combos = defs.reduce<Record<string, string>[]>((acc, o) => acc.flatMap(a => o.values.map(v => ({ ...a, [o.name]: v }))), [{}]);
    if (combos.length > 100) return toast.error("Too many variants", "Keep it to 100 combinations or fewer");
    const base = (f.slug || slugify(f.name) || "item").toUpperCase().slice(0, 14);
    setVariants(combos.map(opts => {
      const existing = variants.find(v => JSON.stringify(v.options) === JSON.stringify(opts));
      return existing ?? { sku: `${base}-${Object.values(opts).map(v => v.replace(/\s+/g, "").slice(0, 4).toUpperCase()).join("-")}`, title: Object.values(opts).join(" / "), options: opts, price: "", stock: "0", lowStockAt: "5", barcode: "" };
    }));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 3) e.name = "At least 3 characters";
    if (!/^[a-z0-9-]+$/.test(f.slug)) e.slug = "Lowercase letters, numbers and dashes";
    if (!/^\d+$/.test(f.price) || +f.price <= 0) e.price = "Enter a price above 0";
    if (!/^\d+$/.test(f.mrp) || +f.mrp <= 0) e.mrp = "Enter the MRP"; else if (+f.mrp < +f.price) e.mrp = "MRP can't be lower than the price";
    if (f.costPrice && !/^\d+$/.test(f.costPrice)) e.costPrice = "Whole rupees";
    if (f.seoTitle.length > 70) e.seoTitle = "Under 70 characters"; if (f.seoDesc.length > 160) e.seoDesc = "Under 160 characters";
    if (!variants.length) e.variants = "Add at least one variant";
    else if (variants.some(v => v.sku.trim().length < 3)) e.variants = "Every variant needs a SKU (3+ characters)";
    else if (new Set(variants.map(v => v.sku.trim())).size !== variants.length) e.variants = "SKUs must be unique";
    else if (variants.some(v => (v.price && !/^\d+$/.test(v.price)) || (!v.id && v.stock && !/^\d+$/.test(v.stock)))) e.variants = "Variant price and stock must be whole numbers";
    if (images.some(i => !/^https?:\/\//.test(i.url))) e.images = "Image URLs must start with https://";
    setErrs(e); return Object.keys(e).length === 0;
  };

  const save = async (status?: string) => {
    if (!validate()) return toast.error("Check the highlighted fields");
    const body = {
      name: f.name.trim(), slug: f.slug, description: f.description, status: status ?? f.status, categoryId: f.categoryId ? +f.categoryId : null, brandId: f.brandId ? +f.brandId : null, vendorId: f.vendorId ? +f.vendorId : null,
      price: +f.price, mrp: +f.mrp, costPrice: f.costPrice ? +f.costPrice : 0, taxRate: +f.taxRate, hsn: f.hsn || null, badge: f.badge || null, featured: f.featured, weightGrams: +f.weightGrams || 500,
      tags: f.tags.split(",").map(t => t.trim()).filter(Boolean), seoTitle: f.seoTitle || null, seoDesc: f.seoDesc || null,
      specs: specs.filter(([k, v]) => k.trim() && v.trim()), attributes: {}, images: images.map(i => ({ url: i.url, alt: i.alt || null, kind: "image" })),
      variants: variants.map(v => ({ id: v.id, sku: v.sku.trim(), title: v.title.trim() || "Default", options: v.options, price: v.price ? +v.price : null, barcode: v.barcode || null, lowStockAt: +v.lowStockAt || 0, ...(v.id ? {} : { stock: +v.stock || 0 }) })),
    };
    try {
      const r = await send({ path: isNew ? "/products" : `/products/${id}`, method: isNew ? "POST" : "PUT", body }).unwrap();
      toast.success(isNew ? "Product created" : "Product saved"); if (isNew) nav(`/products/${r.id}`, { replace: true });
    } catch (e) { const { message, fields } = errorOf(e); setErrs(x => ({ ...x, ...fields })); toast.error("Couldn't save", message); }
  };

  if (error) return <Card><ErrorState error={error} /></Card>;
  if (!isNew && (isLoading || !p)) return <Skeleton className="h-96" />;
  const manage = can("products:manage"); const margin = +f.price && f.costPrice ? Math.round(((+f.price - +f.costPrice) / +f.price) * 100) : null;

  return (
    <>
      <PageHeader back={{ to: "/products", label: "Products" }} title={isNew ? "Add product" : f.name || "Product"}
        subtitle={!isNew && <span className="flex items-center gap-2"><Badge status={p.status} />{p.stock} in stock · {p.sold} sold{p.rating ? ` · ${p.rating}★` : ""}</span>}
        actions={manage && <>{!isNew && <Button variant="ghost" className="text-red-600" onClick={() => setConfirmDelete(true)}>Delete</Button>}<Button loading={saving} onClick={() => save()}>Save</Button>{f.status !== "published" && <Button variant="primary" loading={saving} onClick={() => save("published")}>Save & publish</Button>}</>} />
      {!manage && <div className="mb-4"><Notice>You can view this product but not change it.</Notice></div>}

      <fieldset disabled={!manage} className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Basics"><div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={errs.name} className="sm:col-span-2"><Input value={f.name} invalid={!!errs.name} onChange={e => set("name", e.target.value)} /></Field>
            <Field label="URL slug" required error={errs.slug} hint={`bloom.shop/product/${f.slug || "…"}`} className="sm:col-span-2"><Input value={f.slug} invalid={!!errs.slug} onChange={e => { setSlugTouched(true); set("slug", e.target.value); }} /></Field>
            <Field label="Description" className="sm:col-span-2"><Textarea rows={5} value={f.description} onChange={e => set("description", e.target.value)} /></Field>
          </div></Card>

          <Card title="Images" subtitle="The first image is the main one. Paste a URL or upload (PNG, JPG, WebP up to 5 MB).">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {images.map((im, i) => (
                <div key={im.url + i} className="group relative overflow-hidden rounded-lg border border-line">
                  <img src={im.url} alt={im.alt} className="aspect-square w-full object-cover" />
                  {i === 0 && <Badge tone="brand" className="absolute left-1.5 top-1.5">Main</Badge>}
                  <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-black/50 p-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    <IconButton label="Move earlier" className="text-white hover:bg-white/20 hover:text-white" disabled={i === 0} onClick={() => setImages(a => { const n = [...a]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })}><ArrowUp className="size-4 -rotate-90" /></IconButton>
                    <IconButton label="Move later" className="text-white hover:bg-white/20 hover:text-white" disabled={i === images.length - 1} onClick={() => setImages(a => { const n = [...a]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; })}><ArrowDown className="size-4 -rotate-90" /></IconButton>
                    <IconButton label="Remove image" className="text-white hover:bg-white/20 hover:text-white" onClick={() => setImages(a => a.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
                  </div>
                </div>
              ))}
              <label className="grid aspect-square cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-center text-xs font-semibold text-muted hover:border-[var(--ring)]">
                {uploading ? <Loader2 className="size-5 animate-spin" /> : <span><ImagePlus className="mx-auto mb-1 size-5" />Upload</span>}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; setUploading(true); try { const url = await uploadImage(file); setImages(a => [...a, { url, alt: f.name }]); } catch (err) { toast.error("Upload failed", (err as Error).message); } finally { setUploading(false); e.target.value = ""; } }} />
              </label>
            </div>
            <div className="mt-3 flex gap-2"><Input aria-label="Image URL" placeholder="https://images.example.com/photo.jpg" value={imgUrl} onChange={e => setImgUrl(e.target.value)} /><Button onClick={() => { if (!/^https?:\/\/\S+$/.test(imgUrl)) return toast.error("Enter a full image URL"); setImages(a => [...a, { url: imgUrl, alt: f.name }]); setImgUrl(""); }}>Add URL</Button></div>
            {errs.images && <p className="mt-2 text-xs text-red-600">{errs.images}</p>}
          </Card>

          <Card title="Variants" subtitle="Define options like Colour or Size, then generate every combination.">
            <div className="space-y-2">
              {optionDefs.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <Input aria-label="Option name" className="w-36" placeholder="Colour" value={o.name} onChange={e => setOptionDefs(d => d.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <Input aria-label="Option values" placeholder="Red, Blue, Green" value={o.values} onChange={e => setOptionDefs(d => d.map((x, j) => (j === i ? { ...x, values: e.target.value } : x)))} />
                  <IconButton label="Remove option" onClick={() => setOptionDefs(d => d.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
                </div>
              ))}
              <div className="flex gap-2">{optionDefs.length < 3 && <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setOptionDefs(d => [...d, { name: "", values: "" }])}>Add option</Button>}{optionDefs.length > 0 && <Button size="sm" icon={<Wand2 className="size-3.5" />} onClick={generate}>Generate variants</Button>}</div>
            </div>
            <div className="-mx-4 mt-4 overflow-x-auto border-t border-line">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs font-semibold uppercase text-muted"><th className="px-4 py-2">Variant</th><th className="px-2 py-2">SKU</th><th className="px-2 py-2">Price override</th><th className="px-2 py-2">{isNew ? "Opening stock" : "Stock"}</th><th className="px-2 py-2">Low at</th><th /></tr></thead>
                <tbody>{variants.map((v, i) => {
                  const up = (k: keyof Variant, val: string) => setVariants(a => a.map((x, j) => (j === i ? { ...x, [k]: val } : x)));
                  return (
                    <tr key={v.id ?? `n${i}`} className="border-t border-line">
                      <td className="px-4 py-2"><Input aria-label="Variant name" className="h-8 min-w-[130px]" value={v.title} onChange={e => up("title", e.target.value)} /></td>
                      <td className="px-2 py-2"><Input aria-label="SKU" className="h-8 min-w-[150px] font-mono text-xs" value={v.sku} onChange={e => up("sku", e.target.value.toUpperCase())} /></td>
                      <td className="px-2 py-2"><Input aria-label="Price override" className="h-8 w-24" prefix="₹" placeholder={f.price} value={v.price} onChange={e => up("price", e.target.value.replace(/\D/g, ""))} /></td>
                      <td className="px-2 py-2">{v.id ? <span className="text-muted tabular" title="Change stock from Inventory">{v.available} available</span> : <Input aria-label="Opening stock" className="h-8 w-20" value={v.stock} onChange={e => up("stock", e.target.value.replace(/\D/g, ""))} />}</td>
                      <td className="px-2 py-2"><Input aria-label="Low stock threshold" className="h-8 w-16" value={v.lowStockAt} onChange={e => up("lowStockAt", e.target.value.replace(/\D/g, ""))} /></td>
                      <td className="pr-3"><IconButton label="Remove variant" onClick={() => setVariants(a => a.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            <Button size="sm" className="mt-3" icon={<Plus className="size-3.5" />} onClick={() => setVariants(a => [...a, { sku: "", title: "", options: {}, price: "", stock: "0", lowStockAt: "5", barcode: "" }])}>Add variant</Button>
            {errs.variants && <p className="mt-2 text-xs text-red-600" role="alert">{errs.variants}</p>}
            {!isNew && <p className="mt-2 text-xs text-muted">Existing stock is changed from Inventory › Stock levels, so every change is recorded.</p>}
          </Card>

          <Card title="Specifications" subtitle="Shown in the Specs tab on the product page.">
            <div className="space-y-2">{specs.map(([k, v], i) => (
              <div key={i} className="flex gap-2"><Input aria-label="Spec name" className="w-44" value={k} placeholder="Warranty" onChange={e => setSpecs(s => s.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} /><Input aria-label="Spec value" value={v} placeholder="1 year" onChange={e => setSpecs(s => s.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} /><IconButton label="Remove spec" onClick={() => setSpecs(s => s.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton></div>
            ))}</div>
            <Button size="sm" className="mt-2" icon={<Plus className="size-3.5" />} onClick={() => setSpecs(s => [...s, ["", ""]])}>Add specification</Button>
          </Card>

          <Card title="Search engine listing">
            <div className="mb-4 rounded-lg border border-line p-3"><p className="truncate text-[15px] font-semibold text-sky-700 dark:text-sky-400">{f.seoTitle || `${f.name || "Product name"} | Bloom`}</p><p className="truncate text-xs text-emerald-700">bloom.shop/product/{f.slug}</p><p className="line-clamp-2 text-[13px] text-muted">{f.seoDesc || f.description.slice(0, 160) || "Description shown in search results."}</p></div>
            <div className="grid gap-4"><Field label={`SEO title (${f.seoTitle.length}/70)`} error={errs.seoTitle}><Input value={f.seoTitle} invalid={!!errs.seoTitle} onChange={e => set("seoTitle", e.target.value)} /></Field><Field label={`SEO description (${f.seoDesc.length}/160)`} error={errs.seoDesc}><Textarea rows={2} value={f.seoDesc} invalid={!!errs.seoDesc} onChange={e => set("seoDesc", e.target.value)} /></Field></div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Status"><Select aria-label="Status" value={f.status} onChange={e => set("status", e.target.value)} options={["draft", "published", "archived"]} /><p className="mt-2 text-xs text-muted">Only published products appear in the store.</p><div className="mt-3"><Toggle checked={f.featured} onChange={v => set("featured", v)} label="Feature on the homepage" /></div></Card>
          <Card title="Pricing"><div className="grid gap-4">
            <div className="grid grid-cols-2 gap-3"><Field label="Price" required error={errs.price}><Input prefix="₹" inputMode="numeric" value={f.price} invalid={!!errs.price} onChange={e => set("price", e.target.value.replace(/\D/g, ""))} /></Field><Field label="MRP" required error={errs.mrp}><Input prefix="₹" inputMode="numeric" value={f.mrp} invalid={!!errs.mrp} onChange={e => set("mrp", e.target.value.replace(/\D/g, ""))} /></Field></div>
            {+f.mrp > +f.price && +f.price > 0 && <p className="-mt-2 text-xs text-muted">Shows {Math.round((1 - +f.price / +f.mrp) * 100)}% off</p>}
            <Field label="Cost price" error={errs.costPrice} hint={margin !== null ? `Margin ${margin}% (${inr(+f.price - +f.costPrice)} per unit)` : "Used for profit reports"}><Input prefix="₹" inputMode="numeric" value={f.costPrice} onChange={e => set("costPrice", e.target.value.replace(/\D/g, ""))} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="GST rate"><Select value={f.taxRate} onChange={e => set("taxRate", e.target.value)} options={["0", "5", "12", "18", "28"].map(v => ({ value: v, label: `${v}%` }))} /></Field><Field label="HSN code"><Input value={f.hsn} onChange={e => set("hsn", e.target.value)} /></Field></div>
          </div></Card>
          <Card title="Organisation"><div className="grid gap-4">
            <Field label="Category"><Select value={f.categoryId} onChange={e => set("categoryId", e.target.value)} options={catOptions} placeholder="None" /></Field>
            <Field label="Brand"><Select value={f.brandId} onChange={e => set("brandId", e.target.value)} options={(brands?.data ?? []).map((b: any) => ({ value: b.id, label: b.name }))} placeholder="None" /></Field>
            <Field label="Vendor (marketplace)"><Select value={f.vendorId} onChange={e => set("vendorId", e.target.value)} options={(vendors?.data ?? []).map((b: any) => ({ value: b.id, label: b.name }))} placeholder="Sold by Bloom" /></Field>
            <Field label="Badge" hint="e.g. New, Bestseller, Gift"><Input value={f.badge} onChange={e => set("badge", e.target.value)} /></Field>
            <Field label="Tags" hint="Comma separated"><Input value={f.tags} onChange={e => set("tags", e.target.value)} /></Field>
            <Field label="Shipping weight (grams)"><Input inputMode="numeric" value={f.weightGrams} onChange={e => set("weightGrams", e.target.value.replace(/\D/g, ""))} /></Field>
          </div></Card>
        </div>
      </fieldset>
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this product?" danger confirmLabel="Delete" body="Products that have orders can't be deleted: archive them instead. This can't be undone."
        onConfirm={async () => { try { await send({ path: `/products/${id}`, method: "DELETE" }).unwrap(); toast.success("Product deleted"); nav("/products"); } catch (e) { toast.error("Couldn't delete", errorOf(e).message); setConfirmDelete(false); } }} />
    </>
  );
}
