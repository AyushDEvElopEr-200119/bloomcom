import { useState, type ReactNode } from "react";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useSendMutation } from "@/app/api";
import { useCan, useToast } from "@/app/hooks";
import { Button, ConfirmDialog, Drawer, IconButton, Menu, Notice, PageHeader } from "@/components/ui";
import { DataTable, type BulkAction, type Col, type FilterDef, type TabDef } from "./DataTable";
import { FormFields, toBody, useFieldsForm, type FieldDef } from "./Form";

export type ResourceConfig<T = any> = {
  title: string; subtitle?: ReactNode; singular: string; path: string; module: string;
  columns: Col<T>[]; fields?: FieldDef[]; defaults?: Record<string, any>; filters?: FilterDef[]; tabs?: TabDef[];
  rowHref?: (r: T) => string | undefined; searchPlaceholder?: string; clientSide?: boolean; defaultSort?: string;
  toForm?: (r: T) => Record<string, any>; transform?: (body: Record<string, any>, editing?: T) => Record<string, any>;
  rowActions?: (r: T) => { label: string; onClick: () => void; danger?: boolean }[];
  canDelete?: boolean; canCreate?: boolean; notice?: ReactNode; headerActions?: ReactNode; extraBulk?: BulkAction<T>[];
  baseParams?: Record<string, string | number>;
};

/* Generic list + add/edit drawer + delete for simple admin resources. */
export function ResourcePage<T extends Record<string, any>>({ cfg }: { cfg: ResourceConfig<T> }) {
  const can = useCan(); const manage = can(`${cfg.module}:manage`);
  const [editing, setEditing] = useState<T | null | "new">(null);
  const [deleting, setDeleting] = useState<T | null>(null);
  const [send, { isLoading }] = useSendMutation(); const toast = useToast();

  const del = async (ids: (number | string)[]) => {
    try {
      if (ids.length === 1) { await send({ path: `${cfg.path}/${ids[0]}`, method: "DELETE" }).unwrap(); toast.success(`${cfg.singular} deleted`); }
      else { const r = await send({ path: `${cfg.path}/bulk-delete`, body: { ids } }).unwrap(); toast.success(`Deleted ${r.deleted}`); if (r.blocked?.length) toast.info("Some weren't deleted", r.blocked.join(" · ")); }
    } catch (e: any) { toast.error("Couldn't delete", e?.data?.error); }
  };

  const columns: Col<T>[] = [...cfg.columns];
  if (manage && (cfg.fields || cfg.rowActions || cfg.canDelete !== false)) columns.push({
    key: "_actions", label: "", hideable: false, align: "right", render: r => (
      <Menu trigger={p => <IconButton label="Actions" {...p}><MoreHorizontal className="size-4" /></IconButton>} items={[
        ...(cfg.fields ? [{ label: "Edit", icon: <Pencil className="size-4" />, onClick: () => setEditing(r) }] : []),
        ...(cfg.rowActions?.(r) ?? []),
        ...(cfg.canDelete !== false ? ["divider" as const, { label: "Delete", danger: true, icon: <Trash2 className="size-4" />, onClick: () => setDeleting(r) }] : []),
      ]} />
    ),
  });

  return (
    <>
      <PageHeader title={cfg.title} subtitle={cfg.subtitle} actions={<>{cfg.headerActions}{manage && cfg.fields && cfg.canCreate !== false && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Add {cfg.singular.toLowerCase()}</Button>}</>} />
      {cfg.notice && <div className="mb-4"><Notice>{cfg.notice}</Notice></div>}
      <DataTable<T> path={cfg.path} columns={columns} filters={cfg.filters} tabs={cfg.tabs} rowHref={cfg.rowHref} clientSide={cfg.clientSide} defaultSort={cfg.defaultSort} baseParams={cfg.baseParams}
        searchPlaceholder={cfg.searchPlaceholder ?? `Search ${cfg.title.toLowerCase()}`} exportName={`bloom-${cfg.title.toLowerCase().replace(/\W+/g, "-")}.csv`}
        bulkActions={manage ? [...(cfg.extraBulk ?? []), ...(cfg.canDelete !== false && !cfg.clientSide ? [{ label: "Delete", danger: true, confirm: `Delete {n} ${cfg.title.toLowerCase()}? This can't be undone.`, run: (ids: (number | string)[]) => del(ids) }] : [])] : undefined} />
      {cfg.fields && editing !== null && <ResourceForm cfg={cfg} editing={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${cfg.singular.toLowerCase()}?`} body={`This permanently removes it. This can't be undone.`} danger confirmLabel="Delete" loading={isLoading}
        onConfirm={async () => { if (deleting) await del([deleting.id]); setDeleting(null); }} />
    </>
  );
}

export function ResourceForm<T extends Record<string, any>>({ cfg, editing, onClose, onSaved }: { cfg: ResourceConfig<T>; editing?: T; onClose: () => void; onSaved?: (r: any) => void }) {
  const fields = cfg.fields!;
  const { form, applyServerErrors } = useFieldsForm(fields, editing ? (cfg.toForm ? cfg.toForm(editing) : editing) : undefined, cfg.defaults);
  const [send, { isLoading }] = useSendMutation(); const toast = useToast();
  const submit = form.handleSubmit(async v => {
    let body = toBody(fields, v); if (cfg.transform) body = cfg.transform(body, editing);
    try {
      const r = await send({ path: editing ? `${cfg.path}/${editing.id}` : cfg.path, method: editing ? "PATCH" : "POST", body }).unwrap();
      toast.success(editing ? `${cfg.singular} updated` : `${cfg.singular} created`); onSaved?.(r); onClose();
    } catch (e) { const { message } = applyServerErrors(e); toast.error("Couldn't save", message); }
  });
  return (
    <Drawer open onClose={onClose} title={editing ? `Edit ${cfg.singular.toLowerCase()}` : `New ${cfg.singular.toLowerCase()}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={isLoading} onClick={submit}>{editing ? "Save changes" : `Create ${cfg.singular.toLowerCase()}`}</Button></>}>
      <form onSubmit={submit} noValidate><FormFields fields={fields} form={form} /><button type="submit" className="hidden" /></form>
    </Drawer>
  );
}
