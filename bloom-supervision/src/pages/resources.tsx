import { Link } from "react-router-dom";
import { useState } from "react";
import { useAction, useCan } from "@/app/hooks";
import { useGetQuery } from "@/app/api";
import { Badge, Button, ConfirmDialog } from "@/components/ui";
import { ResourcePage, type ResourceConfig } from "@/components/data/Resource";
import { date, dateTime, inr, num, title } from "@/lib/format";

const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal", "*",
].map(s => ({ value: s, label: s === "*" ? "Everywhere else (*)" : s }));
const active = (r: any) => <Badge status={r.active ? "active" : "inactive"} />;
const state = (r: any) => <Badge status={r.state} />;
const slugHint = "Lowercase letters, numbers and dashes";

export const brandsCfg: ResourceConfig = {
  title: "Brands", singular: "Brand", path: "/brands", module: "catalog", defaultSort: "name",
  columns: [
    { key: "name", label: "Brand", sort: "name", render: b => <span className="flex items-center gap-2">{b.logo ? <img src={b.logo} alt="" className="size-8 rounded object-contain" /> : <span className="grid size-8 place-items-center rounded bg-surface-2 text-xs font-bold">{b.name[0]}</span>}<b>{b.name}</b></span> },
    { key: "about", label: "About", render: b => <span className="line-clamp-1 max-w-md text-muted">{b.about}</span> },
    { key: "productCount", label: "Products", align: "right", render: b => <Link to={`/products?brandId=${b.id}`} className="hover:text-brand">{b.productCount}</Link> },
    { key: "active", label: "Status", render: active },
  ],
  fields: [{ name: "name", label: "Name", required: true }, { name: "slug", label: "URL slug", required: true, pattern: [/^[a-z0-9-]+$/, slugHint] }, { name: "about", label: "About", type: "textarea" }, { name: "logo", label: "Logo", type: "image" }, { name: "active", label: "Show in store", type: "toggle" }],
  defaults: { active: true },
};

export const warehousesCfg: ResourceConfig = {
  title: "Warehouses", singular: "Warehouse", path: "/warehouses", module: "inventory", defaultSort: "name",
  columns: [
    { key: "name", label: "Warehouse", sort: "name", render: w => <span><b>{w.name}</b> {w.isDefault && <Badge tone="brand">Default</Badge>}<span className="block text-xs text-muted">{w.code} · {w.city} {w.pin}</span></span> },
    { key: "manager", label: "Manager", render: w => <span>{w.manager ?? "–"}<span className="block text-xs text-muted">{w.phone}</span></span> },
    { key: "units", label: "Units on hand", align: "right", render: w => <Link to={`/inventory?warehouseId=${w.id}`} className="hover:text-brand">{num(w.units)}</Link> },
    { key: "reserved", label: "Reserved", align: "right", render: w => num(w.reserved) },
    { key: "active", label: "Status", render: active },
  ],
  fields: [{ name: "name", label: "Name", required: true }, { name: "code", label: "Code", required: true, uppercase: true, pattern: [/^[A-Z0-9-]{2,8}$/i, "2–8 letters, numbers or dashes"], span: 1 }, { name: "pin", label: "PIN code", required: true, pattern: [/^\d{6}$/, "6-digit PIN"], span: 1 }, { name: "address", label: "Address", required: true }, { name: "city", label: "City", required: true, span: 1 }, { name: "manager", label: "Manager", span: 1 }, { name: "phone", label: "Phone", span: 1 }, { name: "active", label: "Active", type: "toggle" }, { name: "isDefault", label: "Default warehouse for new stock and orders", type: "toggle" }],
  defaults: { active: true },
};

export const suppliersCfg: ResourceConfig = {
  title: "Suppliers", singular: "Supplier", path: "/suppliers", module: "suppliers", defaultSort: "name", rowHref: s => `/suppliers/${s.id}`,
  columns: [
    { key: "name", label: "Supplier", sort: "name", render: s => <Link to={`/suppliers/${s.id}`} className="font-semibold hover:text-brand">{s.name}</Link> },
    { key: "contact", label: "Contact", render: s => <span>{s.contact}<span className="block text-xs text-muted">{s.email}</span></span> },
    { key: "terms", label: "Terms" },
    { key: "poCount", label: "POs", align: "right" },
    { key: "due", label: "Amount due", align: "right", render: s => <span className={s.due ? "font-semibold text-amber-600" : ""}>{inr(s.due)}</span> },
    { key: "active", label: "Status", render: active },
  ],
  fields: [{ name: "name", label: "Company name", required: true }, { name: "contact", label: "Contact person", span: 1 }, { name: "phone", label: "Phone", span: 1 }, { name: "email", label: "Email", type: "email", span: 1 }, { name: "gstin", label: "GSTIN", uppercase: true, pattern: [/^[0-9A-Z]{15}$/i, "15 characters"], span: 1 }, { name: "address", label: "Address", type: "textarea" }, { name: "terms", label: "Payment terms", type: "select", options: ["Advance 50%", "Net 15", "Net 30", "Net 45", "Net 60"] }, { name: "active", label: "Active", type: "toggle" }],
  defaults: { terms: "Net 30", active: true },
};

export const zonesCfg: ResourceConfig = {
  title: "Shipping zones", subtitle: "Group states into zones, then set delivery methods and rates for each.", singular: "Zone", path: "/shipping-zones", module: "shipping", clientSide: false, defaultSort: "id",
  columns: [
    { key: "name", label: "Zone", render: z => <b>{z.name}</b> },
    { key: "regions", label: "Regions", render: z => <span className="line-clamp-2 max-w-md text-[13px] text-muted">{z.regions.map((r: string) => (r === "*" ? "Everywhere else" : r)).join(", ")}</span> },
    { key: "methods", label: "Methods & rates", render: z => <span className="flex flex-wrap gap-1">{z.methods.map((m: any) => <Badge key={m.id} tone={m.active ? "gray" : "gray"}>{m.name}: {m.rate ? inr(m.rate) : "Free"}{m.freeAbove ? ` (free over ${inr(m.freeAbove)})` : ""}</Badge>)}</span> },
    { key: "active", label: "Status", render: active },
  ],
  fields: [{ name: "name", label: "Zone name", required: true }, { name: "regions", label: "States", type: "multiselect", options: STATES, required: true }, { name: "active", label: "Active", type: "toggle" }],
  defaults: { active: true },
  headerActions: <Button to="/shipping/methods">Delivery methods</Button>,
};

export const methodsCfg: ResourceConfig = {
  title: "Delivery methods", subtitle: "Speed, price and COD availability for each zone. Checkout shows these options.", singular: "Method", path: "/shipping-methods", module: "shipping", defaultSort: "id",
  filters: [],
  columns: [
    { key: "name", label: "Method", render: m => <b>{m.name}</b> },
    { key: "zone", label: "Zone", render: m => m.zone?.name, value: m => m.zone?.name },
    { key: "days", label: "Delivery time", render: m => (m.minDays === m.maxDays ? (m.minDays === 0 ? "Same day" : `${m.minDays} day(s)`) : `${m.minDays}–${m.maxDays} days`) },
    { key: "rate", label: "Rate", sort: "rate", align: "right", render: m => (m.rate ? inr(m.rate) : "Free") },
    { key: "freeAbove", label: "Free above", align: "right", render: m => (m.freeAbove ? inr(m.freeAbove) : "–") },
    { key: "codAllowed", label: "COD", render: m => (m.codAllowed ? "Allowed" : <span className="text-muted">No</span>) },
    { key: "active", label: "Status", render: active },
  ],
  fields: [{ name: "zoneId", label: "Zone", type: "select", numeric: true, required: true, optionsFrom: { path: "/shipping-zones", label: "name" } }, { name: "name", label: "Name", required: true }, { name: "minDays", label: "Min days", type: "number", required: true, min: 0, span: 1 }, { name: "maxDays", label: "Max days", type: "number", required: true, min: 0, span: 1 }, { name: "rate", label: "Rate", type: "money", required: true, min: 0, span: 1 }, { name: "freeAbove", label: "Free above order value", type: "money", min: 0, span: 1 }, { name: "codAllowed", label: "Allow cash on delivery", type: "toggle" }, { name: "active", label: "Active", type: "toggle" }],
  defaults: { codAllowed: true, active: true, minDays: 1, maxDays: 3, rate: 49 },
};

export const couriersCfg: ResourceConfig = {
  title: "Couriers", subtitle: "Delivery partners used for labels and tracking. Lower priority is picked first.", singular: "Courier", path: "/couriers", module: "shipping", defaultSort: "priority",
  notice: "Courier APIs aren't connected in this demo: labels and AWB numbers are generated locally, and tracking updates are entered by staff.",
  columns: [
    { key: "name", label: "Courier", sort: "name", render: c => <span><b>{c.name}</b><span className="block text-xs text-muted">{c.code}</span></span> },
    { key: "priority", label: "Priority", sort: "priority", align: "right" },
    { key: "shipmentCount", label: "Shipments", align: "right", render: c => <Link to={`/shipping/shipments?courierId=${c.id}`} className="hover:text-brand">{num(c.shipmentCount)}</Link> },
    { key: "tracking", label: "Tracking URL", render: c => <span className="font-mono text-xs text-muted">{c.tracking}</span>, defaultHidden: true },
    { key: "connected", label: "API", render: () => <Badge status="not_connected" /> },
    { key: "active", label: "Status", render: active },
  ],
  fields: [{ name: "name", label: "Name", required: true }, { name: "code", label: "Code", required: true, uppercase: true, pattern: [/^[A-Z]{2,5}$/i, "2–5 letters"], span: 1 }, { name: "priority", label: "Priority", type: "number", min: 0, span: 1 }, { name: "tracking", label: "Tracking URL", required: true, hint: "Use {awb} where the tracking number goes", pattern: [/\{awb\}/, "Include {awb}"] }, { name: "active", label: "Active", type: "toggle" }],
  defaults: { active: true, priority: 5 },
};

const dateFields = [{ name: "startsAt", label: "Starts", type: "datetime" as const, span: 1 as const }, { name: "endsAt", label: "Ends", type: "datetime" as const, span: 1 as const }];
export const couponsCfg: ResourceConfig = {
  title: "Coupons", subtitle: "Codes customers enter at checkout.", singular: "Coupon", path: "/coupons", module: "marketing", defaultSort: "createdAt",
  columns: [
    { key: "code", label: "Code", sort: "code", render: c => <span><b className="font-mono">{c.code}</b><span className="block text-xs text-muted">{c.title}</span></span> },
    { key: "type", label: "Discount", render: c => (c.type === "pct" ? `${c.value}%${c.maxDiscount ? ` up to ${inr(c.maxDiscount)}` : ""}` : c.type === "flat" ? `${inr(c.value)} off` : "Free shipping") },
    { key: "minOrder", label: "Min. order", align: "right", render: c => (c.minOrder ? inr(c.minOrder) : "–") },
    { key: "used", label: "Used", sort: "used", align: "right", render: c => `${num(c.used)}${c.usageLimit ? ` / ${num(c.usageLimit)}` : ""}` },
    { key: "endsAt", label: "Expires", sort: "endsAt", render: c => date(c.endsAt) },
    { key: "state", label: "Status", render: state },
  ],
  fields: [{ name: "code", label: "Code", required: true, uppercase: true, pattern: [/^[A-Z0-9]{4,16}$/i, "4–16 letters or numbers"], span: 1 }, { name: "type", label: "Type", type: "select", required: true, options: [{ value: "pct", label: "Percentage off" }, { value: "flat", label: "Fixed amount off" }, { value: "ship", label: "Free shipping" }], span: 1 }, { name: "title", label: "Description shown to customers", required: true }, { name: "value", label: "Value", type: "number", required: true, min: 0, span: 1, hint: "Percent or rupees", showIf: v => v.type !== "ship" }, { name: "maxDiscount", label: "Maximum discount", type: "money", span: 1, showIf: v => v.type === "pct" }, { name: "minOrder", label: "Minimum order", type: "money", min: 0, span: 1 }, { name: "usageLimit", label: "Total uses allowed", type: "number", min: 1, span: 1 }, { name: "perCustomer", label: "Uses per customer", type: "number", min: 1, span: 1 }, ...dateFields, { name: "active", label: "Active", type: "toggle" }],
  defaults: { type: "pct", value: 10, perCustomer: 1, minOrder: 0, active: true },
  transform: b => ({ ...b, value: b.type === "ship" ? 0 : b.value }),
};
export const discountsCfg: ResourceConfig = {
  title: "Discount rules", subtitle: "Automatic discounts: no code needed.", singular: "Rule", path: "/discount-rules", module: "marketing",
  columns: [
    { key: "name", label: "Rule", render: r => <b>{r.name}</b> },
    { key: "kind", label: "Applies to", render: r => `${title(r.kind)}${r.target ? `: ${r.target}` : ""}` },
    { key: "value", label: "Discount", align: "right", render: r => (r.type === "pct" ? `${r.value}%` : inr(r.value)) },
    { key: "endsAt", label: "Ends", render: r => date(r.endsAt) },
    { key: "state", label: "Status", render: state },
  ],
  fields: [{ name: "name", label: "Name", required: true }, { name: "kind", label: "Applies to", type: "select", required: true, options: [{ value: "category", label: "A category" }, { value: "brand", label: "A brand" }, { value: "cart-value", label: "Cart value above" }, { value: "group", label: "A customer group" }, { value: "bogo", label: "Buy one get one" }], span: 1 }, { name: "target", label: "Target", hint: "Category slug (e.g. electronics-audio), brand slug, group name, or minimum cart value. Buy one get one: the value is the discount on every second item (100% = free).", span: 1 }, { name: "type", label: "Type", type: "select", required: true, options: [{ value: "pct", label: "Percent" }, { value: "flat", label: "Fixed amount" }], span: 1 }, { name: "value", label: "Value", type: "number", required: true, min: 1, span: 1 }, ...dateFields, { name: "active", label: "Active", type: "toggle" }],
  defaults: { kind: "category", type: "pct", active: true },
};
export const flashSalesCfg: ResourceConfig = {
  title: "Flash sales", subtitle: "Time-boxed price drops on selected products.", singular: "Flash sale", path: "/flash-sales", module: "marketing", defaultSort: "startsAt",
  columns: [
    { key: "name", label: "Sale", render: f => <b>{f.name}</b> },
    { key: "discount", label: "Discount", align: "right", render: f => `${f.discount}%` },
    { key: "productIds", label: "Products", align: "right", render: f => f.productIds.length },
    { key: "startsAt", label: "Starts", sort: "startsAt", render: f => dateTime(f.startsAt) },
    { key: "endsAt", label: "Ends", render: f => dateTime(f.endsAt) },
    { key: "state", label: "Status", render: state },
  ],
  fields: [{ name: "name", label: "Name", required: true }, { name: "discount", label: "Discount %", type: "percent", required: true, min: 1, max: 90 }, { name: "productIds", label: "Products", type: "multiselect", numeric: true, required: true, optionsFrom: { path: "/products", label: "name", params: { status: "published" } } }, { name: "startsAt", label: "Starts", type: "datetime", required: true, span: 1 }, { name: "endsAt", label: "Ends", type: "datetime", required: true, span: 1 }, { name: "active", label: "Active", type: "toggle" }],
  defaults: { discount: 20, active: true },
};
export const referralsCfg: ResourceConfig = {
  title: "Referrals", subtitle: "Customers inviting friends. Rewards are added as Bloom points.", singular: "Referral", path: "/referrals", module: "marketing", defaultSort: "createdAt", canCreate: false,
  filters: [{ key: "status", label: "Status", type: "select", options: ["invited", "joined", "ordered", "rewarded"] }],
  columns: [
    { key: "referrerId", label: "Referred by", render: r => <Link to={`/customers/${r.referrerId}`} className="hover:text-brand">Customer #{r.referrerId}</Link> },
    { key: "refereeEmail", label: "Friend" },
    { key: "status", label: "Status", render: r => <Badge status={r.status} /> },
    { key: "reward", label: "Reward", align: "right", render: r => `${r.reward} pts` },
    { key: "createdAt", label: "Invited", sort: "createdAt", render: r => date(r.createdAt) },
  ],
  fields: [{ name: "status", label: "Status", type: "select", required: true, options: ["invited", "joined", "ordered", "rewarded"] }, { name: "reward", label: "Reward points", type: "number", min: 0 }],
};

/* campaigns: same resource screen plus a "Send" action (simulated) */
export function CampaignsPage() {
  const [run, { isLoading }] = useAction(); const [sending, setSending] = useState<any>(null);
  const { data: aud } = useGetQuery({ path: `/campaigns/${sending?.id}/audience` }, { skip: !sending });
  const cfg: ResourceConfig = {
    title: "Campaigns", subtitle: "Email, SMS and WhatsApp messages to your customers.", singular: "Campaign", path: "/campaigns", module: "marketing", defaultSort: "createdAt",
    notice: "Email, SMS and WhatsApp providers aren't connected. Sending records the campaign and audience size, but no messages leave the system.",
    filters: [{ key: "channel", label: "Channel", type: "select", options: [{ value: "email", label: "Email" }, { value: "sms", label: "SMS" }, { value: "whatsapp", label: "WhatsApp" }] }, { key: "status", label: "Status", type: "select", options: ["draft", "scheduled", "sent"] }],
    columns: [
      { key: "name", label: "Campaign", render: c => <span><b>{c.name}</b><span className="block max-w-sm truncate text-xs text-muted">{c.message}</span></span> },
      { key: "channel", label: "Channel", render: c => <Badge tone="blue">{c.channel === "sms" ? "SMS" : title(c.channel)}</Badge> },
      { key: "audience", label: "Audience", render: c => title(c.audience.replace("group:", "Group: ")) },
      { key: "status", label: "Status", render: c => <Badge status={c.status} /> },
      { key: "stats", label: "Results", render: c => (c.stats?.sent ? <span className="text-[13px]">{num(c.stats.sent)} sent{c.stats.opened ? ` · ${num(c.stats.opened)} opened · ${num(c.stats.orders)} orders` : ""}{c.stats.simulated ? " (simulated)" : ""}</span> : "–") },
      { key: "sentAt", label: "Sent", sort: "sentAt", render: c => dateTime(c.sentAt ?? c.scheduledAt) },
    ],
    rowActions: c => (c.status !== "sent" ? [{ label: "Send now", onClick: () => setSending(c) }] : []),
    fields: [{ name: "name", label: "Name", required: true }, { name: "channel", label: "Channel", type: "select", required: true, options: [{ value: "email", label: "Email" }, { value: "sms", label: "SMS (max 320 characters)" }, { value: "whatsapp", label: "WhatsApp" }], span: 1 }, { name: "audience", label: "Audience", type: "select", required: true, options: [{ value: "all", label: "All subscribers" }, { value: "group:VIP", label: "VIP group" }, { value: "group:Regular", label: "Regular group" }, { value: "group:New", label: "New customers" }, { value: "abandoned-cart", label: "Abandoned carts" }, { value: "inactive", label: "Inactive 60+ days" }], span: 1 }, { name: "subject", label: "Email subject", showIf: v => v.channel === "email" }, { name: "message", label: "Message", type: "textarea", required: true, maxLength: 1000 }, { name: "scheduledAt", label: "Schedule for (optional)", type: "datetime" }],
    defaults: { channel: "email", audience: "all" },
  };
  return (
    <>
      <ResourcePage cfg={cfg} />
      <ConfirmDialog open={!!sending} onClose={() => setSending(null)} title={`Send “${sending?.name}”?`} confirmLabel="Send (simulated)" loading={isLoading}
        body={`This would reach about ${aud ? num(aud.size) : "…"} ${sending?.channel === "email" ? "inboxes" : "phones"}. The provider isn't connected, so it's recorded but nothing is delivered.`}
        onConfirm={async () => { await run({ path: `/campaigns/${sending.id}/send` }, "Campaign marked as sent"); setSending(null); }} />
    </>
  );
}

export const groupsCfg: ResourceConfig = {
  title: "Customer groups", subtitle: "Group customers for pricing and targeting.", singular: "Group", path: "/customer-groups", module: "customers", defaultSort: "name",
  columns: [{ key: "name", label: "Group", render: g => <b>{g.name}</b> }, { key: "discount", label: "Group discount", align: "right", render: g => (g.discount ? `${g.discount}%` : "–") }, { key: "customerCount", label: "Customers", align: "right", render: g => <Link to={`/customers?groupId=${g.id}`} className="hover:text-brand">{g.customerCount}</Link> }],
  fields: [{ name: "name", label: "Name", required: true }, { name: "discount", label: "Discount for members (%)", type: "percent", min: 0, max: 90 }],
  defaults: { discount: 0 }, transform: b => ({ ...b, discount: b.discount ?? 0 }),
};

export const pagesCfg: ResourceConfig = {
  title: "Pages", subtitle: "About, policies and landing pages on the store.", singular: "Page", path: "/pages", module: "storefront", defaultSort: "updatedAt",
  columns: [{ key: "title", label: "Title", sort: "title", render: p => <span><b>{p.title}</b><span className="block text-xs text-muted">/{p.slug}</span></span> }, { key: "status", label: "Status", render: p => <Badge status={p.status} /> }, { key: "updatedAt", label: "Updated", sort: "updatedAt", render: p => dateTime(p.updatedAt) }],
  fields: [{ name: "title", label: "Title", required: true }, { name: "slug", label: "URL slug", required: true, pattern: [/^[a-z0-9-]+$/, slugHint] }, { name: "content", label: "Content", type: "textarea", required: true }, { name: "status", label: "Status", type: "select", options: ["draft", "published"], required: true }, { name: "seoTitle", label: "SEO title", maxLength: 70 }, { name: "seoDesc", label: "SEO description", type: "textarea", maxLength: 160 }],
  defaults: { status: "draft" },
};
export const bannersCfg: ResourceConfig = {
  title: "Banners", subtitle: "Hero and promo banners on the homepage and category pages.", singular: "Banner", path: "/banners", module: "storefront", defaultSort: "position",
  filters: [{ key: "placement", label: "Placement", type: "select", options: [{ value: "home-hero", label: "Homepage hero" }, { value: "home-promo", label: "Homepage promo" }, { value: "category", label: "Category page" }] }],
  columns: [{ key: "image", label: "", render: b => <img src={b.image} alt="" className="h-12 w-20 rounded-md object-cover" />, hideable: false }, { key: "title", label: "Banner", render: b => <span><b>{b.title}</b><span className="block text-xs text-muted">{b.subtitle}</span></span> }, { key: "placement", label: "Placement", render: b => title(b.placement) }, { key: "position", label: "Order", sort: "position", align: "right" }, { key: "link", label: "Link", render: b => <span className="font-mono text-xs">{b.link}</span> }, { key: "active", label: "Status", render: active }],
  fields: [{ name: "title", label: "Headline", required: true }, { name: "subtitle", label: "Sub-headline" }, { name: "image", label: "Image", type: "image", required: true }, { name: "link", label: "Link", placeholder: "/category/travel" }, { name: "placement", label: "Placement", type: "select", required: true, options: [{ value: "home-hero", label: "Homepage hero" }, { value: "home-promo", label: "Homepage promo" }, { value: "category", label: "Category page" }], span: 1 }, { name: "position", label: "Order", type: "number", min: 0, span: 1 }, ...dateFields, { name: "active", label: "Active", type: "toggle" }],
  defaults: { placement: "home-promo", position: 0, active: true },
};
export const navCfg: ResourceConfig = {
  title: "Navigation", subtitle: "Links in the store's header and footer.", singular: "Link", path: "/nav-items", module: "storefront", defaultSort: "position",
  tabs: [{ key: "header", label: "Header", params: { menu: "header" } }, { key: "footer", label: "Footer", params: { menu: "footer" } }],
  columns: [{ key: "label", label: "Label", render: n => <b>{n.label}</b> }, { key: "href", label: "Goes to", render: n => <span className="font-mono text-xs">{n.href}</span> }, { key: "position", label: "Order", sort: "position", align: "right" }],
  fields: [{ name: "menu", label: "Menu", type: "select", required: true, options: ["header", "footer"], span: 1 }, { name: "position", label: "Order", type: "number", min: 0, span: 1 }, { name: "label", label: "Label", required: true }, { name: "href", label: "Link", required: true, pattern: [/^(\/|https?:\/\/)/, "Start with / or https://"] }, { name: "parentId", label: "Footer column", type: "select", numeric: true, optionsFrom: { path: "/nav-items", label: "label", params: { menu: "footer" } }, hint: "Footer only: put this link under a column heading. Leave empty to make it a column heading itself." }],
  defaults: { menu: "header", position: 0 },
};

export const vendorsCfg: ResourceConfig = {
  title: "Vendors", subtitle: "Marketplace sellers who list products on Bloom.", singular: "Vendor", path: "/vendors", module: "vendors", defaultSort: "createdAt", rowHref: v => `/vendors/${v.id}`,
  tabs: [{ key: "all", label: "All" }, { key: "pending", label: "Awaiting approval", params: { status: "pending" } }, { key: "approved", label: "Approved", params: { status: "approved" } }, { key: "suspended", label: "Suspended", params: { status: "suspended" } }],
  columns: [
    { key: "name", label: "Vendor", sort: "name", render: v => <span><Link to={`/vendors/${v.id}`} className="font-semibold hover:text-brand">{v.name}</Link><span className="block text-xs text-muted">{v.email}</span></span> },
    { key: "status", label: "Status", render: v => <Badge status={v.status} /> },
    { key: "commission", label: "Commission", align: "right", render: v => `${v.commission}%` },
    { key: "productCount", label: "Products", align: "right" },
    { key: "createdAt", label: "Joined", sort: "createdAt", render: v => date(v.createdAt) },
  ],
  fields: [{ name: "name", label: "Business name", required: true }, { name: "email", label: "Email", type: "email", required: true, span: 1 }, { name: "phone", label: "Phone", span: 1 }, { name: "gstin", label: "GSTIN", uppercase: true, pattern: [/^[0-9A-Z]{15}$/i, "15 characters"], span: 1 }, { name: "commission", label: "Commission %", type: "percent", min: 0, max: 50, span: 1 }, { name: "status", label: "Status", type: "select", required: true, options: ["pending", "approved", "suspended"] }, { name: "payoutInfo", label: "Payout account" }],
  defaults: { status: "pending", commission: 10 },
};

export const webhooksCfg: ResourceConfig = {
  title: "Webhooks", subtitle: "Notify other systems when things happen in Bloom.", singular: "Webhook", path: "/webhooks", module: "integrations", defaultSort: "createdAt",
  notice: "Outbound webhooks are disabled in this demo: tests are logged as “simulated” and nothing is sent.",
  columns: [{ key: "url", label: "Endpoint", render: w => <span className="font-mono text-xs">{w.url}</span> }, { key: "events", label: "Events", render: w => <span className="flex flex-wrap gap-1">{w.events.map((e: string) => <Badge key={e}>{e}</Badge>)}</span> }, { key: "secret", label: "Signing secret", render: w => <span className="font-mono text-xs text-muted">{w.secret}</span> }, { key: "active", label: "Status", render: active }],
  fields: [{ name: "url", label: "Endpoint URL", type: "url", required: true, pattern: [/^https:\/\//, "Must use https://"] }, { name: "events", label: "Events", type: "multiselect", required: true, options: ["order.created", "order.status", "order.shipped", "order.delivered", "order.cancelled", "refund.completed", "return.requested", "product.updated", "inventory.low", "customer.created"] }, { name: "active", label: "Active", type: "toggle" }],
  defaults: { active: true },
};

export const Page = ({ cfg }: { cfg: ResourceConfig }) => <ResourcePage cfg={cfg} />;
export const useManage = (m: string) => useCan()(`${m}:manage`);
