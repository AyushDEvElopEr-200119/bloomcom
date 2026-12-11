import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Ban, Coins, Plus } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { useAction, useCan } from "@/app/hooks";
import { Badge, Button, Card, DL, ErrorState, Field, Grid, Input, Modal, Notice, PageHeader, Select, Skeleton, Tabs, Textarea, Toggle } from "@/components/ui";
import { DataTable } from "@/components/data/DataTable";
import { ResourceForm, type ResourceConfig } from "@/components/data/Resource";
import { StatCard } from "@/components/data/Charts";
import { ORDER_LABELS } from "@/lib/constants";
import { ago, date, dateTime, inr, num, title } from "@/lib/format";

const customerCfg: ResourceConfig = {
  title: "Customers", singular: "Customer", path: "/customers", module: "customers", columns: [],
  fields: [{ name: "name", label: "Full name", required: true }, { name: "email", label: "Email", type: "email", required: true, span: 1 }, { name: "phone", label: "Mobile", pattern: [/^\d{10}$/, "10-digit number"], span: 1 }, { name: "groupId", label: "Group", type: "select", numeric: true, optionsFrom: { path: "/customer-groups", label: "name" } }, { name: "notes", label: "Internal notes", type: "textarea", maxLength: 2000 }, { name: "marketing", label: "Subscribed to marketing", type: "toggle" }],
  defaults: { marketing: true },
};

export function CustomersList({ blocked }: { blocked?: boolean }) {
  const can = useCan(); const [adding, setAdding] = useState(false);
  const { data: groups } = useGetQuery({ path: "/customer-groups", params: { pageSize: 100 } });
  return (
    <>
      <PageHeader title={blocked ? "Blocked customers" : "Customers"} subtitle={blocked ? "Blocked customers can't sign in or check out." : "Everyone who has an account with the store."}
        actions={!blocked && can("customers:manage") && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add customer</Button>} />
      <DataTable path="/customers" defaultSort="createdAt" rowHref={c => `/customers/${c.id}`} exportPath="/customers/export" exportName="bloom-customers.csv" searchPlaceholder="Name, email or phone"
        baseParams={blocked ? { status: "blocked" } : undefined}
        tabs={blocked ? undefined : [{ key: "all", label: "All" }, { key: "active", label: "Active", params: { status: "active" } }, { key: "subscribed", label: "Subscribed", params: { marketing: "true" } }]}
        filters={[{ key: "groupId", label: "Group", type: "select", options: (groups?.data ?? []).map((g: any) => ({ value: g.id, label: g.name })) }, { key: "joined", label: "Joined", type: "date-range" }]}
        columns={[
          { key: "name", label: "Customer", sort: "name", render: c => <span><Link to={`/customers/${c.id}`} className="font-semibold hover:text-brand">{c.name}</Link>{c.blocked && <Badge tone="red" className="ml-1.5">Blocked</Badge>}<span className="block text-xs text-muted">{c.email}</span></span> },
          { key: "phone", label: "Phone", render: c => c.phone ?? "–" },
          { key: "group", label: "Group", render: c => (c.group ? <Badge tone={c.group.name === "VIP" ? "violet" : "gray"}>{c.group.name}</Badge> : "–"), value: c => c.group?.name },
          { key: "orders", label: "Orders", align: "right" },
          { key: "spent", label: "Spent", align: "right", render: c => inr(c.spent) },
          { key: "points", label: "Points", align: "right", render: c => num(c.points), defaultHidden: true },
          { key: "lastOrderAt", label: "Last order", render: c => <span className="text-muted">{c.lastOrderAt ? ago(c.lastOrderAt) : "Never"}</span> },
          { key: "createdAt", label: "Joined", sort: "createdAt", render: c => <span className="text-muted">{date(c.createdAt)}</span> },
        ]} />
      {adding && <ResourceForm cfg={customerCfg} onClose={() => setAdding(false)} />}
    </>
  );
}

export function CustomerDetail() {
  const { id } = useParams(); const can = useCan(); const manage = can("customers:manage");
  const { data: c, isLoading, error, refetch } = useGetQuery({ path: `/customers/${id}` });
  const [tab, setTab] = useState<"orders" | "activity" | "addresses" | "points" | "tickets">("orders");
  const [editing, setEditing] = useState(false); const [blocking, setBlocking] = useState(false); const [pointsOpen, setPointsOpen] = useState(false);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !c) return <Skeleton className="h-72" />;
  return (
    <>
      <PageHeader back={{ to: "/customers", label: "Customers" }} title={<span className="flex items-center gap-2">{c.name}{c.blocked && <Badge tone="red">Blocked</Badge>}{c.group && <Badge tone="violet">{c.group.name}</Badge>}</span>} subtitle={`Customer since ${date(c.createdAt)}`}
        actions={manage && <><Button icon={<Coins className="size-4" />} onClick={() => setPointsOpen(true)}>Adjust points</Button><Button icon={<Ban className="size-4" />} onClick={() => setBlocking(true)}>{c.blocked ? "Unblock" : "Block"}</Button><Button variant="primary" onClick={() => setEditing(true)}>Edit</Button></>} />
      {c.blocked && <div className="mb-4"><Notice tone="warn">Blocked: {c.blockNote ?? "no reason recorded"}</Notice></div>}
      <Grid cols={4}>
        <StatCard label="Lifetime spend" value={inr(c.spent)} /><StatCard label="Paid orders" value={num(c.orders)} /><StatCard label="Average order" value={inr(c.aov)} /><StatCard label="Bloom points" value={num(c.points)} hint={`${c.returnsCount} return(s)`} />
      </Grid>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" padded={false}>
          <Tabs className="px-4" value={tab} onChange={setTab} tabs={[{ key: "orders", label: "Orders", count: c.orders?.length ?? 0 }, { key: "activity", label: "Activity" }, { key: "addresses", label: "Addresses" }, { key: "points", label: "Points" }, { key: "tickets", label: "Tickets" }]} />
          <div className="p-4">
            {tab === "orders" && <CustomerOrders c={c} />}
            {tab === "activity" && (c.activity.length ? <ul className="space-y-2.5">{c.activity.map((a: any, i: number) => <li key={i} className="flex justify-between gap-4 text-sm">{a.href ? <Link to={a.href} className="hover:text-brand">{a.text}</Link> : <span>{a.text}</span>}<span className="shrink-0 text-muted">{dateTime(a.at)}</span></li>)}</ul> : <p className="text-sm text-muted">No activity yet.</p>)}
            {tab === "addresses" && (c.addresses?.length ? <div className="grid gap-3 sm:grid-cols-2">{c.addresses.map((a: any) => <div key={a.id} className="rounded-lg border border-line p-3 text-sm"><p className="font-semibold">{a.label} {a.isDefault && <Badge tone="brand">Default</Badge>}</p><p>{a.name}<br />{a.line}<br />{a.city}, {a.state} {a.pin}<br />{a.phone}</p></div>)}</div> : <p className="text-sm text-muted">No saved addresses.</p>)}
            {tab === "points" && <PointsLog id={c.id} />}
            {tab === "tickets" && (c.tickets?.length ? <ul className="space-y-2">{c.tickets.map((t: any) => <li key={t.id} className="flex justify-between text-sm"><Link to={`/support/tickets/${t.id}`} className="hover:text-brand">{t.number}: {t.subject}</Link><Badge status={t.status} /></li>)}</ul> : <p className="text-sm text-muted">No tickets.</p>)}
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Contact"><DL items={[["Email", <a href={`mailto:${c.email}`} className="hover:text-brand">{c.email}</a>], ["Phone", c.phone], ["Marketing", c.marketing ? "Subscribed" : "Not subscribed"], ["Last seen", c.lastSeen ? ago(c.lastSeen) : "–"]]} /></Card>
          <Card title="Internal notes"><p className="whitespace-pre-wrap text-sm">{c.notes || <span className="text-muted">None. Only staff see notes.</span>}</p></Card>
        </div>
      </div>
      {editing && <ResourceForm cfg={customerCfg} editing={c} onClose={() => setEditing(false)} />}
      {blocking && <BlockModal c={c} onClose={() => setBlocking(false)} />}
      {pointsOpen && <PointsModal id={c.id} onClose={() => setPointsOpen(false)} />}
    </>
  );
}
function CustomerOrders({ c }: { c: any }) {
  if (!c.orders?.length) return <p className="text-sm text-muted">No orders yet.</p>;
  return <table className="w-full text-sm"><tbody>{c.orders.map((o: any) => <tr key={o.id} className="border-b border-line last:border-0"><td className="py-2"><Link to={`/orders/${o.id}`} className="font-semibold hover:text-brand">{o.number}</Link></td><td className="py-2 text-muted">{date(o.placedAt)}</td><td className="py-2"><Badge status={o.status}>{ORDER_LABELS[o.status]}</Badge></td><td className="py-2 text-right tabular">{inr(o.total)}</td></tr>)}</tbody></table>;
}
function PointsLog({ id }: { id: number }) {
  const { data } = useGetQuery({ path: "/loyalty", params: { customerId: id, pageSize: 50 } });
  const rows = data?.data ?? [];
  if (!rows.length) return <p className="text-sm text-muted">No points history.</p>;
  return <ul className="space-y-2">{rows.map((e: any) => <li key={e.id} className="flex justify-between text-sm"><span>{e.reason}<span className="block text-xs text-muted">{dateTime(e.createdAt)}</span></span><b className={e.points > 0 ? "text-emerald-600" : "text-red-600"}>{e.points > 0 ? "+" : ""}{e.points}</b></li>)}</ul>;
}
function BlockModal({ c, onClose }: { c: any; onClose: () => void }) {
  const [note, setNote] = useState(""); const [run, { isLoading }] = useAction();
  return (
    <Modal open onClose={onClose} title={c.blocked ? `Unblock ${c.name}?` : `Block ${c.name}?`} size="sm" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} disabled={!c.blocked && note.trim().length < 3} onClick={async () => { if (await run({ path: `/customers/${c.id}`, method: "PATCH", body: c.blocked ? { blocked: false, blockNote: null } : { blocked: true, blockNote: note.trim() } }, c.blocked ? "Customer unblocked" : "Customer blocked")) onClose(); }}>{c.blocked ? "Unblock" : "Block customer"}</Button></>}>
      {c.blocked ? <p className="text-sm">They'll be able to sign in and place orders again.</p> : <Field label="Reason" required hint="Visible to staff only"><Textarea value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Repeated COD refusals" /></Field>}
    </Modal>
  );
}
function PointsModal({ id, onClose }: { id: number; onClose: () => void }) {
  const [mode, setMode] = useState("add"); const [pts, setPts] = useState(""); const [reason, setReason] = useState(""); const [run, { isLoading }] = useAction();
  const n = Number(pts);
  return (
    <Modal open onClose={onClose} title="Adjust Bloom points" size="sm" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} disabled={!(n > 0) || reason.trim().length < 3} onClick={async () => { if (await run({ path: `/customers/${id}/points`, body: { points: mode === "add" ? n : -n, reason: reason.trim() } }, "Points updated")) onClose(); }}>Save</Button></>}>
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3"><Field label="Change"><Select value={mode} onChange={e => setMode(e.target.value)} options={[{ value: "add", label: "Add" }, { value: "remove", label: "Remove" }]} /></Field><Field label="Points"><Input inputMode="numeric" value={pts} onChange={e => setPts(e.target.value.replace(/\D/g, ""))} /></Field></div>
        <Field label="Reason" required><Input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Goodwill for late delivery" /></Field>
      </div>
    </Modal>
  );
}

export function Segments() {
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/segments" });
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  return (
    <>
      <PageHeader title="Segments" subtitle="Live groups worked out from order history. Use them as campaign audiences." actions={<Button to="/marketing/campaigns">Campaigns</Button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {isLoading ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-32" />) : data.data.map((s: any) => (
          <Card key={s.key}>
            <p className="text-sm font-bold">{s.name}</p><p className="text-xs text-muted">{s.rule}</p>
            <p className="mt-3 text-2xl font-extrabold tabular">{num(s.count)}</p><p className="text-xs text-muted">customers · {inr(s.value)} lifetime spend</p>
          </Card>
        ))}
      </div>
    </>
  );
}

/* ---------------- support ---------------- */
const TICKET_STATUS = ["open", "pending", "on_hold", "resolved", "closed"];
export function Tickets({ complaints }: { complaints?: boolean }) {
  return (
    <>
      <PageHeader title={complaints ? "Complaints" : "Support tickets"} subtitle={complaints ? "Tickets marked as complaints. Aim to resolve within 48 hours." : "Customer questions and requests from the store's help pages."} />
      <DataTable path="/tickets" defaultSort="updatedAt" rowHref={t => `/support/tickets/${t.id}`} searchPlaceholder="Ticket, subject, customer or order"
        baseParams={complaints ? { kind: "complaint" } : undefined}
        tabs={[{ key: "active", label: "Open", params: { status: "open,pending,on_hold" } }, { key: "open", label: "Needs reply", params: { status: "open" } }, { key: "resolved", label: "Resolved", params: { status: "resolved,closed" } }, { key: "all", label: "All" }]}
        filters={[{ key: "priority", label: "Priority", type: "select", options: ["urgent", "high", "normal", "low"] }, ...(complaints ? [] : [{ key: "kind", label: "Type", type: "select" as const, options: ["query", "complaint", "request"] }])]}
        columns={[
          { key: "number", label: "Ticket", render: t => <span><Link to={`/support/tickets/${t.id}`} className="font-semibold hover:text-brand">{t.subject}</Link><span className="block text-xs text-muted">{t.number} · {t.topic}{t.orderNumber ? ` · ${t.orderNumber}` : ""}</span></span> },
          { key: "name", label: "Customer", render: t => <span>{t.name}<span className="block text-xs text-muted">{t.email}</span></span> },
          { key: "priority", label: "Priority", sort: "priority", render: t => <Badge tone={t.priority === "urgent" ? "red" : t.priority === "high" ? "amber" : "gray"}>{title(t.priority)}</Badge> },
          { key: "status", label: "Status", render: t => <Badge status={t.status} /> },
          { key: "assignee", label: "Assigned", render: t => t.assignee ?? <span className="text-muted">Unassigned</span> },
          { key: "updatedAt", label: "Updated", sort: "updatedAt", render: t => <span className="text-muted">{ago(t.updatedAt)}</span> },
        ]} />
    </>
  );
}

export function TicketDetail() {
  const { id } = useParams(); const can = useCan(); const manage = can("support:manage");
  const { data: t, isLoading, error, refetch } = useGetQuery({ path: `/tickets/${id}` });
  const [run, { isLoading: busy }] = useAction(); const [body, setBody] = useState(""); const [internal, setInternal] = useState(false); const [resolve, setResolve] = useState(false);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  if (isLoading || !t) return <Skeleton className="h-72" />;
  const patch = (d: any) => run({ path: `/tickets/${t.id}`, method: "PATCH", body: d }, "Ticket updated");
  return (
    <>
      <PageHeader back={{ to: "/support/tickets", label: "Tickets" }} title={t.subject} subtitle={<span className="flex items-center gap-2">{t.number}<Badge status={t.status} />{t.kind === "complaint" && <Badge tone="red">Complaint</Badge>}</span>} />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Conversation">
            <ul className="space-y-3">{t.messages.map((m: any) => (
              <li key={m.id} className={`rounded-lg border p-3 text-sm ${m.internal ? "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10" : m.from === "staff" ? "ml-8 border-line bg-surface-2" : "mr-8 border-line"}`}>
                <p className="mb-1 text-xs text-muted"><b className="text-ink">{m.author}</b> · {m.internal ? "Internal note" : m.from === "staff" ? "Reply" : "Customer"} · {dateTime(m.createdAt)}</p>
                <p className="whitespace-pre-wrap">{m.body}</p>
              </li>
            ))}</ul>
            {manage && (
              <div className="mt-4 border-t border-line pt-4">
                <Field label={internal ? "Internal note (customer won't see it)" : "Reply to customer"}><Textarea rows={4} value={body} onChange={e => setBody(e.target.value)} /></Field>
                {!internal && <p className="mt-1 text-xs text-muted">Email isn't connected in this demo: the reply is saved to the ticket but not emailed.</p>}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-4"><Toggle checked={internal} onChange={setInternal} label="Internal note" />{!internal && <Toggle checked={resolve} onChange={setResolve} label="Mark resolved" />}</div>
                  <Button variant="primary" loading={busy} disabled={body.trim().length < 2} onClick={async () => { if (await run({ path: `/tickets/${t.id}/messages`, body: { body: body.trim(), internal, status: !internal && resolve ? "resolved" : undefined } }, internal ? "Note added" : "Reply saved")) { setBody(""); setResolve(false); } }}>{internal ? "Add note" : "Send reply"}</Button>
                </div>
              </div>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Ticket">
            {manage ? <div className="grid gap-3">
              <Field label="Status"><Select value={t.status} onChange={e => patch({ status: e.target.value })} options={TICKET_STATUS.map(s => ({ value: s, label: title(s) }))} /></Field>
              <Field label="Priority"><Select value={t.priority} onChange={e => patch({ priority: e.target.value })} options={["low", "normal", "high", "urgent"].map(s => ({ value: s, label: title(s) }))} /></Field>
              <Field label="Type"><Select value={t.kind} onChange={e => patch({ kind: e.target.value })} options={["query", "complaint", "request"].map(s => ({ value: s, label: title(s) }))} /></Field>
            </div> : <DL items={[["Status", title(t.status)], ["Priority", title(t.priority)], ["Type", title(t.kind)]]} />}
            <div className="mt-3"><DL items={[["Topic", t.topic], ["Assigned", t.assignee], ["Opened", dateTime(t.createdAt)]]} /></div>
          </Card>
          <Card title="Customer"><p className="font-semibold">{t.customer ? <Link to={`/customers/${t.customer.id}`} className="hover:text-brand">{t.name}</Link> : t.name}</p><p className="text-sm text-muted">{t.email}</p>
            {t.order && <p className="mt-2 text-sm">Order <Link to={`/orders/${t.order.id}`} className="font-semibold hover:text-brand">{t.order.number}</Link> · {ORDER_LABELS[t.order.status]} · {inr(t.order.total)}</p>}</Card>
        </div>
      </div>
    </>
  );
}
