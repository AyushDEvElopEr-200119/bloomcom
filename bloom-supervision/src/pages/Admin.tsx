import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, KeyRound, Plus, ShieldCheck } from "lucide-react";
import { errorOf, useChangePasswordMutation, useGetQuery, useSendMutation } from "@/app/api";
import { useAction, useCan, useMe, useToast } from "@/app/hooks";
import { useAppDispatch } from "@/app/store";
import { userUpdated } from "@/app/authSlice";
import { Badge, Button, Card, Checkbox, ConfirmDialog, DL, Drawer, Empty, ErrorState, Field, Input, Modal, Notice, PageHeader, Select, Skeleton, Toggle, clsx } from "@/components/ui";
import { DataTable } from "@/components/data/DataTable";
import { ResourcePage, type ResourceConfig } from "@/components/data/Resource";
import { ago, dateTime, title } from "@/lib/format";

/* ================= staff ================= */
export function StaffList() {
  const { data: roles } = useGetQuery({ path: "/staff/roles" }); const me = useMe();
  const cfg: ResourceConfig = {
    title: "Team members", subtitle: "People who can sign in to Supervision. What they can do comes from their role.", singular: "Team member", path: "/staff/users", module: "staff", defaultSort: "createdAt",
    tabs: [{ key: "all", label: "All" }, { key: "active", label: "Active", params: { status: "active" } }, { key: "disabled", label: "Disabled", params: { status: "disabled" } }],
    filters: [{ key: "roleId", label: "Role", type: "select", options: (roles?.data ?? []).map((r: any) => ({ value: r.id, label: r.name })) }],
    columns: [
      { key: "name", label: "Name", sort: "name", render: s => <span><b>{s.name}</b>{s.id === me?.id && <Badge tone="brand" className="ml-1.5">You</Badge>}<span className="block text-xs text-muted">{s.email}</span></span> },
      { key: "role", label: "Role", render: s => s.role?.name, value: s => s.role?.name },
      { key: "twoFactor", label: "2-step sign-in", render: s => (s.twoFactor ? <Badge status="active">On</Badge> : <span className="text-muted">Off</span>) },
      { key: "lastLoginAt", label: "Last sign-in", sort: "lastLoginAt", render: s => <span className="text-muted">{s.lastLoginAt ? ago(s.lastLoginAt) : "Never"}</span> },
      { key: "active", label: "Status", render: s => <Badge status={s.active ? "active" : "inactive"}>{s.active ? "Active" : "Disabled"}</Badge> },
    ],
    fields: [
      { name: "name", label: "Full name", required: true }, { name: "email", label: "Work email", type: "email", required: true },
      { name: "roleId", label: "Role", type: "select", numeric: true, required: true, options: (roles?.data ?? []).map((r: any) => ({ value: r.id, label: r.name })) },
      { name: "password", label: "Password", hint: "At least 10 characters. Leave empty when editing to keep the current one.", pattern: [/^.{10,}$/, "At least 10 characters"] },
      { name: "active", label: "Can sign in", type: "toggle" },
    ],
    defaults: { active: true },
    toForm: s => ({ ...s, password: "" }),
    transform: (b, editing) => { const out = { ...b }; if (!out.password) delete out.password; if (!editing && !b.password) out.password = ""; return out; },
  };
  return <ResourcePage cfg={cfg} />;
}

export function Roles() {
  const can = useCan(); const manage = can("staff:manage");
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/staff/roles" }); const { data: perms } = useGetQuery({ path: "/staff/permissions" });
  const [editing, setEditing] = useState<any>(null); const [deleting, setDeleting] = useState<any>(null); const [run, { isLoading: busy }] = useAction();
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  return (
    <>
      <PageHeader title="Roles & permissions" subtitle="Each role sets which sections a person can view or manage." actions={manage && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing({ name: "", description: "", permissions: [] })}>New role</Button>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {isLoading ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-36" />) : data.data.map((r: any) => (
          <Card key={r.id}>
            <div className="flex items-start justify-between gap-2"><div><p className="font-bold">{r.name} {r.system && <Badge tone="brand">System</Badge>}</p><p className="text-xs text-muted">{r.description}</p></div><span className="text-xs text-muted">{r.staffCount} member(s)</span></div>
            <p className="mt-3 text-[13px]">{r.permissions.includes("*") ? "Full access to everything" : `${r.permissions.filter((p: string) => p.endsWith(":manage")).length} manage · ${r.permissions.filter((p: string) => p.endsWith(":view")).length} view-only`}</p>
            {manage && !r.system && <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => setEditing(r)}>Edit permissions</Button><Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDeleting(r)}>Delete</Button></div>}
          </Card>
        ))}
      </div>
      {editing && perms && <RoleDrawer role={editing} modules={perms.modules} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.name}?`} danger confirmLabel="Delete" loading={busy} body="Roles that still have members can't be deleted."
        onConfirm={async () => { await run({ path: `/staff/roles/${deleting.id}`, method: "DELETE" }, "Role deleted"); setDeleting(null); }} />
    </>
  );
}
function RoleDrawer({ role, modules, onClose }: { role: any; modules: { key: string; label: string }[]; onClose: () => void }) {
  const [name, setName] = useState(role.name); const [desc, setDesc] = useState(role.description ?? ""); const [p, setP] = useState<Set<string>>(new Set(role.permissions));
  const [send, { isLoading }] = useSendMutation(); const toast = useToast();
  const level = (m: string) => (p.has(`${m}:manage`) ? "manage" : p.has(`${m}:view`) ? "view" : "none");
  const setLevel = (m: string, l: string) => setP(prev => { const n = new Set(prev); n.delete(`${m}:view`); n.delete(`${m}:manage`); if (l === "view") n.add(`${m}:view`); if (l === "manage") { n.add(`${m}:view`); n.add(`${m}:manage`); } return n; });
  const save = async () => {
    if (name.trim().length < 2) return toast.error("Give the role a name");
    try { await send({ path: role.id ? `/staff/roles/${role.id}` : "/staff/roles", method: role.id ? "PATCH" : "POST", body: { name: name.trim(), description: desc || null, permissions: [...p] } }).unwrap(); toast.success("Role saved"); onClose(); }
    catch (e) { toast.error("Couldn't save", errorOf(e).message); }
  };
  return (
    <Drawer open wide onClose={onClose} title={role.id ? `Edit ${role.name}` : "New role"} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} onClick={save}>Save role</Button></>}>
      <div className="grid gap-4">
        <Field label="Role name" required><Input value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Description"><Input value={desc} onChange={e => setDesc(e.target.value)} /></Field>
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line text-left text-xs uppercase text-muted"><th className="py-2">Section</th>{["none", "view", "manage"].map(l => <th key={l} className="py-2 text-center">{l === "none" ? "No access" : title(l)}</th>)}</tr></thead>
          <tbody>{modules.map(m => (
            <tr key={m.key} className="border-b border-line last:border-0">
              <td className="py-2 font-medium">{m.label}</td>
              {["none", "view", "manage"].map(l => <td key={l} className="py-2 text-center"><input type="radio" name={`perm-${m.key}`} aria-label={`${m.label}: ${l}`} checked={level(m.key) === l} onChange={() => setLevel(m.key, l)} className="size-4 accent-[var(--brand)]" /></td>)}
            </tr>
          ))}</tbody>
        </table>
        <p className="text-xs text-muted">Manage includes view. Changes apply the next time each member's session refreshes (within 15 minutes).</p>
      </div>
    </Drawer>
  );
}

export function ActivityLog() {
  return (
    <>
      <PageHeader title="Activity log" subtitle="Everything staff changed, newest first. Entries can't be edited or deleted." />
      <DataTable path="/staff/activity" defaultSort="createdAt" searchPlaceholder="Search by person, action or detail"
        filters={[{ key: "entity", label: "Area", type: "select", options: ["order", "product", "inventory", "return", "refund", "customer", "settings", "staff", "role", "coupon", "campaign", "shipment", "supplier", "vendor", "integration"].map(v => ({ value: v, label: title(v) })) }]}
        columns={[
          { key: "createdAt", label: "When", render: a => <span className="text-muted" title={dateTime(a.createdAt)}>{dateTime(a.createdAt)}</span> },
          { key: "staffName", label: "Who" },
          { key: "action", label: "Action", render: a => <Badge>{a.action}</Badge> },
          { key: "summary", label: "Detail", render: a => <span className="block max-w-lg">{a.summary}</span> },
        ]} />
    </>
  );
}
export function Logins() {
  return (
    <>
      <PageHeader title="Sign-in history" subtitle="Successful and failed sign-ins to Supervision." />
      <DataTable path="/staff/logins" defaultSort="createdAt" searchPlaceholder="Email"
        tabs={[{ key: "all", label: "All" }, { key: "failed", label: "Failed", params: { status: "failed" } }, { key: "success", label: "Successful", params: { status: "success" } }]}
        columns={[
          { key: "createdAt", label: "When", render: l => dateTime(l.createdAt) },
          { key: "email", label: "Email" },
          { key: "success", label: "Result", render: l => <Badge status={l.success ? "completed" : "failed"}>{l.success ? "Signed in" : "Failed"}</Badge> },
          { key: "ip", label: "IP address", render: l => <span className="font-mono text-xs">{l.ip ?? "–"}</span> },
          { key: "userAgent", label: "Device", render: l => <span className="block max-w-xs truncate text-xs text-muted">{l.userAgent ?? "–"}</span> },
        ]} />
    </>
  );
}

/* ================= my account ================= */
export function Account() {
  const me = useMe(); const toast = useToast(); const d = useAppDispatch();
  const [change, { isLoading }] = useChangePasswordMutation(); const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [setup, setSetup] = useState<{ secret: string; otpauth: string } | null>(null); const [code, setCode] = useState(""); const [send, { isLoading: busy }] = useSendMutation();
  const pwErr = pw.next && pw.next.length < 10 ? "At least 10 characters" : pw.confirm && pw.confirm !== pw.next ? "Passwords don't match" : "";
  const twoFa = async (path: string, body: any, ok: string, on: boolean) => { try { await send({ path, body }).unwrap(); toast.success(ok); d(userUpdated({ twoFactor: on })); setSetup(null); setCode(""); } catch (e) { toast.error("Couldn't update", errorOf(e).message); } };
  if (!me) return null;
  return (
    <>
      <PageHeader title="My account" subtitle={`${me.name} · ${me.email} · ${me.role}`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Change password">
          <form className="grid gap-4" onSubmit={async e => { e.preventDefault(); if (pwErr || !pw.current) return; try { await change({ current: pw.current, next: pw.next }).unwrap(); toast.success("Password changed", "Other sessions were signed out."); setPw({ current: "", next: "", confirm: "" }); } catch (err) { toast.error("Couldn't change password", errorOf(err).message); } }}>
            <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="New password" hint="At least 10 characters"><Input type="password" autoComplete="new-password" value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} /></Field>
            <Field label="Confirm new password" error={pwErr}><Input type="password" autoComplete="new-password" invalid={!!pwErr} value={pw.confirm} onChange={e => setPw({ ...pw, confirm: e.target.value })} /></Field>
            <div><Button type="submit" variant="primary" loading={isLoading} disabled={!pw.current || !pw.next || !!pwErr || pw.confirm !== pw.next}>Change password</Button></div>
          </form>
        </Card>
        <Card title="Two-step sign-in" subtitle="Ask for a 6-digit code from an authenticator app when signing in.">
          {me.twoFactor ? (
            <div className="space-y-3"><p className="flex items-center gap-2 text-sm font-semibold text-emerald-600"><ShieldCheck className="size-4" />On</p>
              <Field label="Enter a current code to turn it off"><Input inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /></Field>
              <Button loading={busy} disabled={code.length !== 6} onClick={() => twoFa("/staff/me/2fa/disable", { code }, "Two-step sign-in turned off", false)}>Turn off</Button></div>
          ) : setup ? (
            <div className="space-y-3 text-sm">
              <p>1. In your authenticator app (Google Authenticator, 1Password, Authy…), add an account with this key:</p>
              <div className="flex items-center gap-2"><code className="flex-1 break-all rounded-md bg-surface-2 px-3 py-2 font-mono text-xs">{setup.secret}</code><Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => navigator.clipboard.writeText(setup.secret).then(() => toast.success("Key copied"))}>Copy</Button></div>
              <p>2. Enter the 6-digit code it shows:</p>
              <div className="flex gap-2"><Input aria-label="Authenticator code" inputMode="numeric" maxLength={6} className="w-32" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /><Button variant="primary" loading={busy} disabled={code.length !== 6} onClick={() => twoFa("/staff/me/2fa/enable", { code }, "Two-step sign-in is on", true)}>Turn on</Button></div>
            </div>
          ) : <Button variant="primary" icon={<KeyRound className="size-4" />} loading={busy} onClick={async () => { try { setSetup(await send({ path: "/staff/me/2fa/setup" }).unwrap()); } catch (e) { toast.error("Couldn't start setup", errorOf(e).message); } }}>Set up two-step sign-in</Button>}
        </Card>
      </div>
    </>
  );
}

/* ================= integrations ================= */
const KIND_LABEL: Record<string, string> = { payment: "Payment gateways", shipping: "Shipping & couriers", email: "Email", sms: "SMS", whatsapp: "WhatsApp", analytics: "Analytics", accounting: "Accounting" };
export function Integrations() {
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/integrations" }); const [open, setOpen] = useState<any>(null);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  const groups = Object.entries((data?.data ?? []).reduce((g: Record<string, any[]>, i: any) => ({ ...g, [i.kind]: [...(g[i.kind] ?? []), i] }), {})) as [string, any[]][];
  return (
    <>
      <PageHeader title="Apps & providers" subtitle="Payment, shipping and messaging providers." />
      <Notice tone="warn">Nothing here is really connected in this demo. You can save settings and run a test, but no request leaves Bloom.</Notice>
      {isLoading ? <Skeleton className="mt-4 h-64" /> : groups.map(([kind, items]) => (
        <section key={kind} className="mt-6"><h2 className="mb-2 text-sm font-bold text-muted">{KIND_LABEL[kind] ?? title(kind)}</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(i => (
            <Card key={i.id}><div className="flex items-start justify-between gap-2"><div><p className="font-bold">{i.name}</p><p className="text-xs text-muted">{i.provider}</p></div><Badge status={i.status} /></div>
              <div className="mt-3 flex items-center justify-between"><span className="text-xs text-muted">{i.enabled ? "Enabled" : "Disabled"}</span><Button size="sm" onClick={() => setOpen(i)}>Configure</Button></div></Card>
          ))}</div>
        </section>
      ))}
      {open && <IntegrationDrawer i={open} onClose={() => setOpen(null)} />}
    </>
  );
}
function IntegrationDrawer({ i, onClose }: { i: any; onClose: () => void }) {
  const can = useCan(); const manage = can("integrations:manage"); const toast = useToast();
  const [cfg, setCfg] = useState<Record<string, string>>(i.config); const [enabled, setEnabled] = useState(i.enabled); const [run, { isLoading }] = useAction();
  const keys = Object.keys(i.config).length ? Object.keys(i.config) : ["apiKey"];
  return (
    <Drawer open onClose={onClose} title={i.name} footer={manage && <><Button loading={isLoading} onClick={async () => { const r = await run({ path: `/integrations/${i.id}/test` }); if (r) toast.info("Test result", r.message); }}>Test connection</Button><Button variant="primary" loading={isLoading} onClick={async () => { if (await run({ path: `/integrations/${i.id}`, method: "PATCH", body: { enabled, config: cfg } }, `${i.name} saved`)) onClose(); }}>Save</Button></>}>
      <div className="grid gap-4">
        <Notice>Secrets are stored and shown masked. Leave a masked value as is to keep it.</Notice>
        <Toggle checked={enabled} onChange={setEnabled} label="Enabled" disabled={!manage} />
        {keys.map(k => <Field key={k} label={title(k.replace(/([A-Z])/g, " $1").toLowerCase())}><Input disabled={!manage} value={cfg[k] ?? ""} onChange={e => setCfg({ ...cfg, [k]: e.target.value })} type={/secret|password/i.test(k) && !String(cfg[k] ?? "").startsWith("••••") ? "password" : "text"} /></Field>)}
      </div>
    </Drawer>
  );
}

const SCOPES = ["orders:read", "orders:write", "products:read", "products:write", "customers:read", "inventory:read", "inventory:write"];
export function ApiKeys() {
  const can = useCan(); const manage = can("integrations:manage"); const toast = useToast();
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/api-keys" });
  const [creating, setCreating] = useState(false); const [name, setName] = useState(""); const [scopes, setScopes] = useState<string[]>(["orders:read"]);
  const [created, setCreated] = useState<string | null>(null); const [revoking, setRevoking] = useState<any>(null); const [run, { isLoading: busy }] = useAction();
  useEffect(() => { if (!creating) { setName(""); setScopes(["orders:read"]); } }, [creating]);
  if (error) return <Card><ErrorState error={error} retry={refetch} /></Card>;
  return (
    <>
      <PageHeader title="API keys" subtitle="Keys let other systems use Bloom's API. Only test-mode keys exist in this demo." actions={manage && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Create key</Button>} />
      <Card padded={false}>
        {isLoading ? <div className="p-4"><Skeleton className="h-32" /></div> : data.data.length === 0 ? <Empty title="No API keys" /> : (
          <table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs uppercase text-muted"><th className="px-4 py-2.5">Name</th><th className="px-4 py-2.5">Key</th><th className="px-4 py-2.5">Scopes</th><th className="px-4 py-2.5">Last used</th><th className="px-4 py-2.5">Status</th><th /></tr></thead>
            <tbody>{data.data.map((k: any) => <tr key={k.id} className={clsx("border-b border-line last:border-0", k.revoked && "opacity-60")}><td className="px-4 py-2.5 font-semibold">{k.name}</td><td className="px-4 py-2.5 font-mono text-xs">{k.prefix}…</td><td className="px-4 py-2.5"><span className="flex flex-wrap gap-1">{k.scopes.map((s: string) => <Badge key={s}>{s}</Badge>)}</span></td><td className="px-4 py-2.5 text-muted">{k.lastUsedAt ? ago(k.lastUsedAt) : "Never"}</td><td className="px-4 py-2.5"><Badge status={k.revoked ? "failed" : "active"}>{k.revoked ? "Revoked" : "Active"}</Badge></td><td className="px-4 py-2.5 text-right">{manage && !k.revoked && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setRevoking(k)}>Revoke</Button>}</td></tr>)}</tbody></table>
        )}
      </Card>
      <Modal open={creating} onClose={() => setCreating(false)} title="Create API key" footer={<><Button onClick={() => setCreating(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={name.trim().length < 2 || !scopes.length} onClick={async () => { const r = await run({ path: "/api-keys", body: { name: name.trim(), scopes } }); if (r) { setCreating(false); setCreated(r.key); } }}>Create</Button></>}>
        <div className="grid gap-4"><Field label="Name" hint="e.g. Warehouse app"><Input value={name} onChange={e => setName(e.target.value)} /></Field>
          <fieldset><legend className="mb-2 text-[13px] font-semibold">Scopes</legend><div className="grid grid-cols-2 gap-2">{SCOPES.map(s => <Checkbox key={s} label={s} checked={scopes.includes(s)} onChange={v => setScopes(x => (v ? [...x, s] : x.filter(y => y !== s)))} />)}</div></fieldset></div>
      </Modal>
      <Modal open={!!created} onClose={() => setCreated(null)} title="Copy your new key" footer={<Button variant="primary" onClick={() => setCreated(null)}>Done</Button>}>
        <Notice tone="warn">This is the only time the full key is shown.</Notice>
        <div className="mt-3 flex items-center gap-2"><code className="flex-1 break-all rounded-md bg-surface-2 px-3 py-2 font-mono text-xs">{created}</code><Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => navigator.clipboard.writeText(created!).then(() => toast.success("Key copied"))}>Copy</Button></div>
      </Modal>
      <ConfirmDialog open={!!revoking} onClose={() => setRevoking(null)} danger title={`Revoke ${revoking?.name}?`} confirmLabel="Revoke" body="Anything using this key stops working immediately. This can't be undone." loading={busy}
        onConfirm={async () => { await run({ path: `/api-keys/${revoking.id}/revoke` }, "Key revoked"); setRevoking(null); }} />
    </>
  );
}

/* ================= notifications ================= */
export function Notifications() {
  const [run] = useAction();
  return (
    <>
      <PageHeader title="Notifications" subtitle="Alerts about orders, stock, returns and tickets." actions={<Button onClick={() => run({ path: "/notifications/read" }, "All marked as read")}>Mark all as read</Button>} />
      <DataTable path="/notifications" defaultSort="createdAt" rowHref={n => n.href ?? undefined}
        tabs={[{ key: "all", label: "All" }, { key: "unread", label: "Unread", params: { status: "unread" } }]}
        columns={[
          { key: "title", label: "Notification", render: n => <span className="flex items-start gap-2">{!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}<span><b>{n.title}</b><span className="block text-[13px] text-muted">{n.body}</span></span></span> },
          { key: "createdAt", label: "When", render: n => <span className="text-muted">{ago(n.createdAt)}</span> },
          { key: "_a", label: "", hideable: false, align: "right", render: n => n.href && <Link to={n.href} className="text-[13px] font-semibold text-brand">Open</Link> },
        ]} />
    </>
  );
}
