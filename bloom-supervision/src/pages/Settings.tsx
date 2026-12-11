import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Eye, EyeOff } from "lucide-react";
import { useGetQuery, useSendMutation } from "@/app/api";
import { useAction, useCan, useToast } from "@/app/hooks";
import { Button, Card, ErrorState, IconButton, Input, Notice, PageHeader, Skeleton, clsx } from "@/components/ui";
import { FormFields, toBody, useFieldsForm, type FieldDef } from "@/components/data/Form";
import { NotFound } from "@/pages/misc";

type Section = { title: string; subtitle: string; module: "settings" | "storefront"; fields: FieldDef[]; notice?: string };
const yes = (name: string, label: string): FieldDef => ({ name, label, type: "toggle" });
export const SECTIONS: Record<string, Section> = {
  general: { title: "Store details", subtitle: "Shown on invoices, emails and the store footer.", module: "settings", fields: [
    { name: "storeName", label: "Store name", required: true, span: 1 }, { name: "tagline", label: "Tagline", span: 1 }, { name: "legalName", label: "Legal business name" },
    { name: "email", label: "Support email", type: "email", required: true, span: 1 }, { name: "phone", label: "Support phone", required: true, span: 1 },
    { name: "address", label: "Registered address", type: "textarea" }, { name: "gstin", label: "GSTIN", uppercase: true, pattern: [/^[0-9A-Z]{15}$/i, "15 characters"], span: 1 },
    { name: "orderPrefix", label: "Order number prefix", uppercase: true, pattern: [/^[A-Z]{1,4}$/i, "1–4 letters"], span: 1 },
    { name: "currency", label: "Currency", type: "select", options: [{ value: "INR", label: "Indian rupee (₹)" }], span: 1 }, { name: "timezone", label: "Time zone", type: "select", options: ["Asia/Kolkata"], span: 1 },
  ] },
  checkout: { title: "Checkout & payments", subtitle: "Rules the store applies at checkout.", module: "settings", fields: [
    yes("guestCheckout", "Allow checkout without an account"), yes("codEnabled", "Offer cash on delivery"),
    { name: "codMaxOrder", label: "COD limit (max order value)", type: "money", min: 0, span: 1, showIf: v => v.codEnabled }, { name: "codFee", label: "COD fee", type: "money", min: 0, span: 1, showIf: v => v.codEnabled },
    { name: "standardFee", label: "Standard delivery fee", type: "money", min: 0, span: 1 }, { name: "freeShippingAbove", label: "Free delivery above", type: "money", min: 0, span: 1 },
    { name: "minOrder", label: "Minimum order value", type: "money", min: 0, span: 1 },
    yes("pointsEnabled", "Bloom points (loyalty)"), { name: "pointsPer100", label: "Points earned per ₹100", type: "number", min: 0, max: 50, span: 1, showIf: v => v.pointsEnabled }, { name: "maxPointsPct", label: "Max % of an order payable with points", type: "percent", min: 0, max: 100, span: 1, showIf: v => v.pointsEnabled },
  ], notice: "Payment gateways are set up in Integrations. None is connected in this demo." },
  orders: { title: "Orders & returns", subtitle: "How orders flow and what customers can return.", module: "settings", fields: [
    yes("autoConfirmPrepaid", "Confirm prepaid orders automatically once payment is verified"),
    { name: "cancelWindow", label: "Customers can cancel", type: "select", options: [{ value: "before_shipping", label: "Until the order ships" }, { value: "before_packing", label: "Until packing starts" }, { value: "never", label: "Never (contact support)" }] },
    { name: "returnDays", label: "Return window (days)", type: "number", min: 0, max: 90, span: 1 }, { name: "exchangeDays", label: "Exchange window (days)", type: "number", min: 0, max: 90, span: 1 },
    { name: "invoicePrefix", label: "Invoice prefix", uppercase: true, span: 1 }, yes("lowStockAlert", "Notify staff when stock runs low"),
  ] },
  tax: { title: "Tax", subtitle: "GST settings for prices and invoices.", module: "settings", fields: [
    yes("gstEnabled", "Charge GST"), yes("pricesIncludeTax", "Prices I enter include GST"), yes("showTaxBreakup", "Show CGST/SGST/IGST split on invoices"),
    { name: "defaultRate", label: "Default GST rate for new products", type: "select", options: ["0", "5", "12", "18", "28"].map(v => ({ value: v, label: `${v}%` })) },
  ] },
  notifications: { title: "Notifications", subtitle: "Which customer messages are sent, and where staff alerts go.", module: "settings", fields: [
    yes("orderPlaced", "Order confirmation"), yes("orderShipped", "Order shipped"), yes("orderDelivered", "Order delivered"), yes("refundIssued", "Refund issued"),
    yes("lowStock", "Low stock alerts to staff"), yes("newTicket", "New support ticket alerts to staff"), { name: "adminEmail", label: "Staff alert email", type: "email", required: true },
  ], notice: "Email, SMS and WhatsApp providers aren't connected, so these preferences are saved but no messages are sent." },
  security: { title: "Security", subtitle: "Sign-in rules for staff accounts.", module: "settings", fields: [
    yes("require2faForOwners", "Require two-factor sign-in for owners"), { name: "sessionHours", label: "Stay signed in for (hours)", type: "number", min: 1, max: 72, span: 1 },
    { name: "passwordMinLength", label: "Minimum password length", type: "number", min: 8, max: 64, span: 1 }, { name: "allowedIps", label: "Allowed IP addresses", type: "textarea", hint: "One per line. Leave empty to allow all. (Saved only: not enforced in this demo.)" },
  ] },
  localization: { title: "Localisation", subtitle: "Formats used across the store.", module: "settings", fields: [
    { name: "country", label: "Country", type: "select", options: [{ value: "IN", label: "India" }], span: 1 }, { name: "dateFormat", label: "Date format", type: "select", options: ["DD MMM YYYY", "DD/MM/YYYY", "YYYY-MM-DD"], span: 1 },
    { name: "weightUnit", label: "Weight unit", type: "select", options: [{ value: "g", label: "Grams" }, { value: "kg", label: "Kilograms" }], span: 1 }, { name: "dimensionUnit", label: "Dimension unit", type: "select", options: [{ value: "cm", label: "Centimetres" }, { value: "in", label: "Inches" }], span: 1 },
  ] },
  /* storefront-owned sections */
  branding: { title: "Branding", subtitle: "Logo and colours used by the store and this admin.", module: "storefront", fields: [
    { name: "logoText", label: "Logo text", span: 1 }, { name: "font", label: "Font", type: "select", options: ["Sofia Sans", "Inter", "DM Sans", "Nunito"], span: 1 },
    { name: "logoUrl", label: "Logo image", type: "image", hint: "Optional. Leave empty to use the text logo." }, { name: "faviconUrl", label: "Favicon", type: "image" },
    { name: "primary", label: "Primary colour", type: "color", required: true, span: 1 }, { name: "secondary", label: "Secondary colour", type: "color", required: true, span: 1 }, { name: "accent", label: "Accent colour", type: "color", required: true, span: 1 },
    { name: "radius", label: "Corner radius (px)", type: "number", min: 0, max: 32, span: 1 }, yes("darkMode", "Offer dark mode on the store"),
  ] },
  theme: { title: "Theme", subtitle: "Layout choices for the store.", module: "storefront", fields: [
    { name: "template", label: "Template", type: "select", options: [{ value: "bloom-classic", label: "Bloom Classic" }, { value: "bloom-minimal", label: "Bloom Minimal (preview)" }] },
    { name: "headerStyle", label: "Header", type: "select", options: [{ value: "floating", label: "Floating" }, { value: "solid", label: "Solid" }], span: 1 }, { name: "productCard", label: "Product cards", type: "select", options: [{ value: "rounded", label: "Rounded" }, { value: "square", label: "Square" }], span: 1 },
    yes("announcementOn", "Show announcement bar"), { name: "announcement", label: "Announcement text", maxLength: 140, showIf: v => v.announcementOn },
  ], notice: "The storefront isn't connected to this API yet, so theme changes are saved here and will apply once it is." },
  seo: { title: "SEO", subtitle: "How the store appears in search results and link previews.", module: "storefront", fields: [
    { name: "title", label: "Homepage title", maxLength: 70, required: true }, { name: "description", label: "Meta description", type: "textarea", maxLength: 160 }, { name: "ogImage", label: "Social share image", type: "image" },
    { name: "robots", label: "Search engines", type: "select", options: [{ value: "index,follow", label: "Allow indexing" }, { value: "noindex,nofollow", label: "Hide from search engines" }] }, yes("sitemap", "Generate sitemap.xml"),
  ] },
  domain: { title: "Domain", subtitle: "The web address customers use.", module: "storefront", fields: [
    { name: "primary", label: "Primary domain", required: true, pattern: [/^[a-z0-9.-]+\.[a-z]{2,}$/, "Like shop.example.com"] }, yes("forceHttps", "Always use HTTPS"),
  ], notice: "DNS isn't checked in this demo: the domain is saved but shown as not connected." },
  social: { title: "Social links", subtitle: "Shown in the store footer.", module: "storefront", fields: ["instagram", "facebook", "x", "youtube", "linkedin"].map(k => ({ name: k, label: k === "x" ? "X (Twitter)" : k[0].toUpperCase() + k.slice(1), type: "url" as const })) },
};

export function SettingsPage({ sectionKey }: { sectionKey?: string }) {
  const params = useParams(); const key = sectionKey ?? params.key ?? "";
  const sec = SECTIONS[key];
  if (!sec) return <NotFound />;
  return <SettingsForm key={key} k={key} sec={sec} />;
}
function SettingsForm({ k, sec }: { k: string; sec: Section }) {
  const can = useCan(); const manage = can(`${sec.module}:manage`); const toast = useToast();
  const { data, isLoading, error, refetch } = useGetQuery({ path: `/settings/${k}` });
  const initial = data ? Object.fromEntries(Object.entries(data).map(([kk, v]) => [kk, typeof v === "number" ? String(v) : v])) : undefined;
  const { form, applyServerErrors } = useFieldsForm(sec.fields, initial);
  const [send, { isLoading: saving }] = useSendMutation();
  const submit = form.handleSubmit(async v => {
    const body = toBody(sec.fields, v);
    for (const f of sec.fields) if (f.type === "select" && /^\d+$/.test(String(body[f.name])) && typeof data?.[f.name] === "number") body[f.name] = Number(body[f.name]);
    for (const [kk, vv] of Object.entries(body)) if (vv === null) body[kk] = "";
    try { await send({ path: `/settings/${k}`, method: "PUT", body }).unwrap(); toast.success(`${sec.title} saved`); form.reset(form.getValues()); }
    catch (e) { const { message } = applyServerErrors(e); toast.error("Couldn't save", message); }
  });
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  return (
    <>
      <PageHeader title={sec.title} subtitle={sec.subtitle} actions={manage && <Button variant="primary" loading={saving} disabled={isLoading || !form.formState.isDirty} onClick={submit}>Save</Button>} />
      {sec.notice && <div className="mb-4"><Notice>{sec.notice}</Notice></div>}
      {!manage && <div className="mb-4"><Notice>You can view these settings but not change them.</Notice></div>}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">{isLoading ? <Skeleton className="h-64" /> : <form onSubmit={submit} noValidate><fieldset disabled={!manage}><FormFields fields={sec.fields} form={form} /></fieldset><button type="submit" className="hidden" /></form>}</Card>
        {k === "branding" && <BrandPreview v={form.watch()} />}
        {k === "domain" && data && <Card title="Status"><p className="text-sm"><b>{data.primary}</b></p><p className="mt-1 text-sm text-muted">Not connected. Point an A record at your host, then verify (verification isn't available in this demo).</p></Card>}
      </div>
    </>
  );
}
function BrandPreview({ v }: { v: Record<string, any> }) {
  const ok = (c: string) => /^#[0-9a-f]{6}$/i.test(c ?? "");
  const p = ok(v.primary) ? v.primary : "#E5487A", s = ok(v.secondary) ? v.secondary : "#F7A23B", a = ok(v.accent) ? v.accent : "#EE6F55"; const r = Math.min(32, Math.max(0, Number(v.radius) || 0));
  return (
    <Card title="Preview" subtitle="Saving also updates this admin's accent colour.">
      <div className="overflow-hidden border border-line bg-white p-4 text-neutral-900" style={{ borderRadius: r, fontFamily: v.font }}>
        <p className="text-xl font-extrabold" style={{ color: p }}>{v.logoUrl ? <img src={v.logoUrl} alt="" className="h-8" /> : v.logoText || "bloom"}</p>
        <div className="mt-3 h-20 p-3 text-sm font-bold text-white" style={{ background: `linear-gradient(120deg, ${p}, ${a} 60%, ${s})`, borderRadius: r * 0.75 }}>Summer edit · up to 40% off</div>
        <div className="mt-3 flex gap-2"><span className="px-3 py-1.5 text-xs font-bold text-white" style={{ background: p, borderRadius: r }}>Add to cart</span><span className="border px-3 py-1.5 text-xs font-bold" style={{ borderColor: p, color: p, borderRadius: r }}>Wishlist</span></div>
      </div>
    </Card>
  );
}

/* Homepage builder: reorder, show/hide and rename sections. */
export function Homepage() {
  const can = useCan(); const manage = can("storefront:manage");
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/home-sections" });
  const [list, setList] = useState<any[]>([]); const [run, { isLoading: saving }] = useAction();
  useEffect(() => { if (data) setList(data.data); }, [data]);
  const dirty = data && JSON.stringify(list) !== JSON.stringify(data.data);
  const move = (i: number, d: number) => setList(l => { const n = [...l]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  return (
    <>
      <PageHeader title="Homepage" subtitle="Choose which sections appear on the store's homepage, and in what order."
        actions={<>{dirty && <Button onClick={() => setList(data.data)}>Discard</Button>}{manage && <Button variant="primary" disabled={!dirty} loading={saving} onClick={() => run({ path: "/home-sections", method: "PUT", body: { sections: list.map(s => ({ id: s.id, title: s.title, visible: s.visible, config: s.config })) } }, "Homepage saved")}>Save layout</Button>}</>} />
      <Notice>Banners for the hero and promo slots are managed in <Link to="/storefront/banners" className="font-semibold text-brand">Banners</Link>.</Notice>
      <Card className="mt-4" padded={false}>
        {isLoading ? <div className="p-4"><Skeleton className="h-64" /></div> : list.map((s, i) => (
          <div key={s.id} className={clsx("flex items-center gap-3 border-b border-line px-4 py-3 last:border-0", !s.visible && "opacity-60")}>
            <span className="w-6 text-center text-xs font-bold text-muted tabular">{i + 1}</span>
            <div className="min-w-0 flex-1"><Input aria-label={`Title for ${s.type}`} disabled={!manage} className="h-8 max-w-sm font-semibold" value={s.title} onChange={e => setList(l => l.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} /><p className="mt-0.5 text-xs text-muted">{s.type}</p></div>
            {manage && <><IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-30"><ArrowUp className="size-4" /></IconButton><IconButton label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-30"><ArrowDown className="size-4" /></IconButton>
              <IconButton label={s.visible ? `Hide ${s.title}` : `Show ${s.title}`} onClick={() => setList(l => l.map((x, j) => (j === i ? { ...x, visible: !x.visible } : x)))}>{s.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</IconButton></>}
          </div>
        ))}
      </Card>
    </>
  );
}
