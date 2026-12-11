import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { useGetQuery } from "@/app/api";
import { useAction, useCan } from "@/app/hooks";
import { Badge, Button, Card, ConfirmDialog, Empty, ErrorState, IconButton, PageHeader, Skeleton } from "@/components/ui";
import { ResourceForm, type ResourceConfig } from "@/components/data/Resource";

const catCfg = (parents: { value: number; label: string }[]): ResourceConfig => ({
  title: "Categories", singular: "Category", path: "/categories", module: "catalog", columns: [],
  fields: [
    { name: "name", label: "Name", required: true }, { name: "slug", label: "URL slug", hint: "Leave empty to generate from the name", pattern: [/^[a-z0-9-]+$/, "Lowercase letters, numbers and dashes"] },
    { name: "parentId", label: "Parent category", type: "select", numeric: true, options: parents, hint: "Leave empty for a top-level category" },
    { name: "image", label: "Image", type: "image" }, { name: "attrs", label: "Product attributes", type: "tags", hint: "e.g. Material, Fit. Shown when editing products in this category" },
    { name: "seoTitle", label: "SEO title", maxLength: 70 }, { name: "seoDesc", label: "SEO description", type: "textarea", maxLength: 160 }, { name: "active", label: "Show in store", type: "toggle" },
  ],
  defaults: { active: true },
  transform: b => ({ ...b, slug: b.slug || undefined, image: b.image ?? "" }),
});

export function Categories() {
  const { data, isLoading, error, refetch } = useGetQuery({ path: "/categories" });
  const can = useCan(); const manage = can("catalog:manage"); const [run] = useAction();
  const [editing, setEditing] = useState<any>(null); const [deleting, setDeleting] = useState<any>(null);
  const tree = data?.tree ?? [];
  const cfg = catCfg(tree.map((c: any) => ({ value: c.id, label: c.name })));
  const move = (list: any[], i: number, d: number) => { const ids = list.map(x => x.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; run({ path: "/categories/reorder", body: { ids } }, "Order updated"); };
  const Row = ({ c, list, i, child }: { c: any; list: any[]; i: number; child?: boolean }) => (
    <div className={`flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0 ${child ? "pl-12" : ""}`}>
      {!child && (c.image ? <img src={c.image} alt="" className="size-9 rounded-md object-cover" /> : <span className="size-9 rounded-md bg-surface-2" />)}
      <div className="min-w-0 flex-1"><p className={child ? "text-sm" : "font-semibold"}>{c.name} {!c.active && <Badge>Hidden</Badge>}</p><p className="text-xs text-muted">/{c.slug} · <Link to={`/products?categoryId=${c.id}`} className="hover:text-brand">{c.productCount} products</Link>{c.attrs?.length ? ` · ${c.attrs.join(", ")}` : ""}</p></div>
      {manage && <div className="flex">
        <IconButton label="Move up" disabled={i === 0} onClick={() => move(list, i, -1)} className="disabled:opacity-30"><ArrowUp className="size-4" /></IconButton>
        <IconButton label="Move down" disabled={i === list.length - 1} onClick={() => move(list, i, 1)} className="disabled:opacity-30"><ArrowDown className="size-4" /></IconButton>
        <IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil className="size-4" /></IconButton>
        <IconButton label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 className="size-4" /></IconButton>
      </div>}
    </div>
  );
  return (
    <>
      <PageHeader title="Categories" subtitle="Two levels: departments and their subcategories. Order here is the order in the store menu." actions={manage && <Button variant="primary" icon={<FolderPlus className="size-4" />} onClick={() => setEditing("new")}>Add category</Button>} />
      <Card padded={false}>
        {error ? <ErrorState error={error} retry={refetch} /> : isLoading ? <div className="p-4"><Skeleton className="h-64" /></div> : tree.length === 0 ? <Empty title="No categories yet" /> :
          tree.map((c: any, i: number) => <div key={c.id}><Row c={c} list={tree} i={i} />{c.children.map((s: any, j: number) => <Row key={s.id} c={s} list={c.children} i={j} child />)}</div>)}
      </Card>
      {editing && <ResourceForm cfg={cfg} editing={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.name}?`} danger confirmLabel="Delete" body="Categories with products or subcategories can't be deleted. This can't be undone."
        onConfirm={async () => { await run({ path: `/categories/${deleting.id}`, method: "DELETE" }, "Category deleted"); setDeleting(null); }} />
    </>
  );
}
