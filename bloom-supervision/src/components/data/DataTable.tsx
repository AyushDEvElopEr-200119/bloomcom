import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, Download, Filter, RotateCw, Search, X } from "lucide-react";
import { useGetQuery, type Params } from "@/app/api";
import { download, useToast } from "@/app/hooks";
import { Button, Checkbox, ConfirmDialog, Empty, ErrorState, IconButton, Input, Menu, Select, Skeleton, Tabs, clsx } from "@/components/ui";

export type Col<T = any> = { key: string; label: string; render?: (row: T) => ReactNode; value?: (row: T) => unknown; sort?: string; align?: "right" | "center"; className?: string; defaultHidden?: boolean; hideable?: boolean };
export type FilterDef = { key: string; label: string; type: "select"; options: (string | { value: string | number; label: string })[] } | { key: string; label: string; type: "date-range" };
export type BulkAction<T = any> = { label: string; danger?: boolean; confirm?: string; run: (ids: (number | string)[], rows: T[]) => unknown };
export type TabDef = { key: string; label: string; params?: Params };

type Props<T> = {
  path: string; columns: Col<T>[]; filters?: FilterDef[]; tabs?: TabDef[]; baseParams?: Params;
  rowHref?: (row: T) => string | undefined; rowKey?: (row: T) => number | string;
  bulkActions?: BulkAction<T>[]; exportPath?: string; exportName?: string; searchPlaceholder?: string;
  empty?: ReactNode; toolbar?: ReactNode; summary?: (resp: any) => ReactNode; defaultSort?: string; pageSize?: number;
  clientSide?: boolean; // endpoint returns { data } without paging: search/sort/paginate in the browser
  urlState?: boolean; // keep state in the URL (default true; turn off for a second table on the same page)
  tabCounts?: Record<string, number>;
};

function useTableState(urlState: boolean) {
  const [sp, setSp] = useSearchParams(); const [local, setLocal] = useState<Record<string, string>>({});
  const get = (k: string) => (urlState ? sp.get(k) ?? "" : local[k] ?? "");
  const set = (patch: Record<string, string | undefined>) => {
    const reset = !("page" in patch);
    if (urlState) setSp(prev => { const n = new URLSearchParams(prev); for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k); if (reset) n.delete("page"); return n; }, { replace: true });
    else setLocal(prev => { const n = { ...prev }; for (const [k, v] of Object.entries(patch)) v ? (n[k] = v) : delete n[k]; if (reset) delete n.page; return n; });
  };
  return { get, set };
}

const cellText = (c: Col, row: any) => { const v = c.value ? c.value(row) : row[c.key]; return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); };

export function DataTable<T extends Record<string, any>>(props: Props<T>) {
  const { path, columns, filters = [], tabs, baseParams, rowHref, rowKey = (r: T) => r.id, bulkActions, exportPath, exportName, searchPlaceholder = "Search", empty, toolbar, summary, defaultSort, pageSize = 20, clientSide, urlState = true, tabCounts } = props;
  const st = useTableState(urlState); const nav = useNavigate(); const toast = useToast();
  const [q, setQ] = useState(st.get("q"));
  useEffect(() => { const id = setTimeout(() => q !== st.get("q") && st.set({ q: q || undefined }), 300); return () => clearTimeout(id); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const tab = st.get("tab") || tabs?.[0]?.key || "";
  const tabParams = tabs?.find(t => t.key === tab)?.params ?? {};
  const page = Number(st.get("page") || 1), sort = st.get("sort") || defaultSort || "", dir = st.get("dir") || "desc";
  const filterValues: Params = {};
  for (const f of filters) { if (f.type === "date-range") { filterValues.from = st.get("from") || undefined; filterValues.to = st.get("to") || undefined; } else filterValues[f.key] = st.get(f.key) || undefined; }
  const params: Params = clientSide ? { ...baseParams, ...tabParams } : { ...baseParams, ...tabParams, ...filterValues, q: st.get("q") || undefined, page, pageSize, sort: sort || undefined, dir };
  const query = useGetQuery({ path, params });
  const { isFetching, error, refetch } = query;
  // keep the previous page on screen while the next page or filter loads, but never rows from another address
  const shown = useRef<{ path: string; data: any } | null>(null);
  if (query.currentData) shown.current = { path, data: query.currentData };
  const resp = query.currentData ?? (shown.current?.path === path ? shown.current.data : undefined);
  const isLoading = query.isLoading || (!resp && query.isFetching);

  // client-side mode
  let rows: T[] = resp?.data ?? []; let total = resp?.total ?? rows.length; let pages = resp?.pages ?? 1;
  if (clientSide && resp) {
    const needle = st.get("q").toLowerCase();
    let all = needle ? rows.filter(r => columns.some(c => cellText(c, r).toLowerCase().includes(needle))) : rows;
    for (const f of filters) if (f.type === "select" && st.get(f.key)) all = all.filter(r => String(r[f.key]) === st.get(f.key));
    if (sort) { const c = columns.find(x => (x.sort ?? x.key) === sort); if (c) all = [...all].sort((a, b) => { const x = c.value ? c.value(a) : a[c.key], y = c.value ? c.value(b) : b[c.key]; return (x! > y! ? 1 : x! < y! ? -1 : 0) * (dir === "asc" ? 1 : -1); }); }
    total = all.length; pages = Math.max(1, Math.ceil(total / pageSize)); rows = all.slice((page - 1) * pageSize, page * pageSize);
  }

  // column visibility, remembered per table
  const storeKey = `sv:cols:${path}`;
  const [hidden, setHidden] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(storeKey) ?? "null") ?? columns.filter(c => c.defaultHidden).map(c => c.key); } catch { return []; } });
  useEffect(() => localStorage.setItem(storeKey, JSON.stringify(hidden)), [hidden, storeKey]);
  const visible = columns.filter(c => !hidden.includes(c.key));

  // selection
  const [sel, setSel] = useState<Set<number | string>>(new Set());
  useEffect(() => setSel(new Set()), [path, tab, page, st.get("q")]); // eslint-disable-line react-hooks/exhaustive-deps
  const allOnPage = rows.length > 0 && rows.every(r => sel.has(rowKey(r)));
  const [pending, setPending] = useState<BulkAction<T> | null>(null); const [busy, setBusy] = useState(false);
  const runBulk = async (a: BulkAction<T>) => { setBusy(true); try { await a.run([...sel], rows.filter(r => sel.has(rowKey(r)))); setSel(new Set()); } finally { setBusy(false); setPending(null); } };

  const activeFilters = filters.filter(f => (f.type === "date-range" ? st.get("from") || st.get("to") : st.get(f.key))).length;
  const [showFilters, setShowFilters] = useState(activeFilters > 0);

  const exportCsv = async () => {
    try {
      if (exportPath) return await download(exportPath, { ...baseParams, ...tabParams, ...filterValues, q: st.get("q") || undefined }, exportName ?? "export.csv");
      const cols = visible.filter(c => c.key !== "_actions");
      const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
      const csv = [cols.map(c => esc(c.label)).join(","), ...rows.map(r => cols.map(c => esc(cellText(c, r))).join(","))].join("\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = exportName ?? "export.csv"; a.click();
      if (pages > 1) toast.info("Exported this page", "This list exports the rows currently shown.");
    } catch { toast.error("Export failed"); }
  };

  const toggleSort = (c: Col<T>) => { const k = c.sort ?? c.key; st.set({ sort: k, dir: sort === k && dir === "desc" ? "asc" : "desc" }); };

  return (
    <div className="card">
      {tabs && <div className="px-3 pt-1"><Tabs tabs={tabs.map(t => ({ key: t.key, label: t.label, count: tabCounts?.[t.key] }))} value={tab} onChange={k => st.set({ tab: k === tabs[0].key ? undefined : k })} className="border-b-0" /></div>}
      {summary && resp && <div className="border-t border-line px-4 py-3">{summary(resp)}</div>}
      <div className="flex flex-wrap items-center gap-2 border-y border-line px-3 py-2.5">
        <div className="relative min-w-[200px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label={searchPlaceholder} value={q} onChange={e => setQ(e.target.value)} placeholder={searchPlaceholder} className="pl-8 h-8" />
          {q && <button aria-label="Clear search" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-ink"><X className="size-3.5" /></button>}
        </div>
        {filters.length > 0 && <Button size="sm" icon={<Filter className="size-3.5" />} onClick={() => setShowFilters(s => !s)} aria-expanded={showFilters}>Filters{activeFilters ? ` (${activeFilters})` : ""}</Button>}
        <div className="ml-auto flex items-center gap-1">
          {toolbar}
          <IconButton label="Refresh" onClick={() => refetch()}><RotateCw className={clsx("size-4", isFetching && "animate-spin")} /></IconButton>
          <Menu trigger={p => <IconButton label="Columns" {...p}><Columns3 className="size-4" /></IconButton>} items={columns.filter(c => c.hideable !== false && c.label).map(c => ({ label: <span className="flex items-center gap-2"><input type="checkbox" readOnly checked={!hidden.includes(c.key)} className="accent-[var(--brand)]" />{c.label}</span>, onClick: () => setHidden(h => (h.includes(c.key) ? h.filter(x => x !== c.key) : [...h, c.key])) }))} />
          <IconButton label="Export CSV" onClick={exportCsv}><Download className="size-4" /></IconButton>
        </div>
      </div>
      {showFilters && filters.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 border-b border-line bg-surface-2/40 px-3 py-3">
          {filters.map(f => f.type === "select" ? (
            <label key={f.key} className="flex flex-col gap-1 text-xs font-semibold text-muted">{f.label}
              <Select className="h-8 min-w-[150px]" value={st.get(f.key)} onChange={e => st.set({ [f.key]: e.target.value || undefined })} options={f.options} placeholder="Any" />
            </label>
          ) : (
            <div key={f.key} className="flex items-end gap-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted">From<Input type="date" className="h-8" value={st.get("from")} onChange={e => st.set({ from: e.target.value || undefined })} /></label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted">To<Input type="date" className="h-8" value={st.get("to")} onChange={e => st.set({ to: e.target.value || undefined })} /></label>
            </div>
          ))}
          {activeFilters > 0 && <Button size="sm" variant="ghost" onClick={() => st.set(Object.fromEntries(filters.flatMap(f => (f.type === "date-range" ? [["from", undefined], ["to", undefined]] : [[f.key, undefined]]))))}>Clear filters</Button>}
        </div>
      )}
      {sel.size > 0 && bulkActions && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] px-3 py-2 text-sm">
          <span className="font-semibold">{sel.size} selected</span>
          {bulkActions.map(a => <Button key={a.label} size="sm" variant={a.danger ? "danger" : "secondary"} loading={busy && pending === a} onClick={() => (a.confirm ? setPending(a) : (setPending(a), runBulk(a)))}>{a.label}</Button>)}
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Clear</Button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs font-semibold uppercase tracking-wide text-muted">
              {bulkActions && <th className="w-10 px-3 py-2.5"><Checkbox label="Select all on this page" checked={allOnPage} indeterminate={!allOnPage && rows.some(r => sel.has(rowKey(r)))} onChange={v => setSel(s => { const n = new Set(s); rows.forEach(r => (v ? n.add(rowKey(r)) : n.delete(rowKey(r)))); return n; })} /></th>}
              {visible.map(c => {
                const k = c.sort ?? c.key; const active = sort === k;
                return (
                  <th key={c.key} className={clsx("px-3 py-2.5 whitespace-nowrap", c.align === "right" && "text-right", c.align === "center" && "text-center")} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
                    {c.sort || (clientSide && c.label) ? <button onClick={() => toggleSort(c)} className={clsx("inline-flex items-center gap-1 uppercase hover:text-ink", active && "text-ink")}>{c.label}{active && (dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}</button> : c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {isLoading ? Array.from({ length: 6 }, (_, i) => (
              <tr key={i} className="border-b border-line last:border-0">{bulkActions && <td className="px-3 py-3" />}{visible.map(c => <td key={c.key} className="px-3 py-3"><Skeleton className="h-4 w-full max-w-[160px]" /></td>)}</tr>
            )) : error ? (
              <tr><td colSpan={visible.length + 1}><ErrorState error={error} retry={refetch} /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={visible.length + 1}>{empty ?? <Empty title={st.get("q") || activeFilters ? "No matches" : "Nothing here yet"} body={st.get("q") || activeFilters ? "Try a different search or clear the filters." : undefined} />}</td></tr>
            ) : rows.map(r => {
              const href = rowHref?.(r); const id = rowKey(r);
              return (
                <tr key={id} onClick={href ? e => { if ((e.target as HTMLElement).closest("a,button,input,label,select")) return; e.metaKey || e.ctrlKey ? window.open(href, "_blank") : nav(href); } : undefined}
                  className={clsx("border-b border-line last:border-0 transition-colors", href && "cursor-pointer hover:bg-surface-2/60", sel.has(id) && "bg-[color-mix(in_oklab,var(--brand)_5%,transparent)]", isFetching && "opacity-70")}>
                  {bulkActions && <td className="px-3 py-2.5"><Checkbox label="Select row" checked={sel.has(id)} onChange={v => setSel(s => { const n = new Set(s); v ? n.add(id) : n.delete(id); return n; })} /></td>}
                  {visible.map(c => <td key={c.key} className={clsx("px-3 py-2.5 align-middle", c.align === "right" && "text-right tabular", c.align === "center" && "text-center", c.className)}>{c.render ? c.render(r) : (r[c.key] ?? "–")}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!isLoading && !error && total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-[13px] text-muted">
          <span>{((page - 1) * pageSize + 1).toLocaleString("en-IN")}–{Math.min(page * pageSize, total).toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}</span>
          <div className="flex items-center gap-1">
            <IconButton label="Previous page" disabled={page <= 1} onClick={() => st.set({ page: String(page - 1) })} className="disabled:opacity-40"><ChevronLeft className="size-4" /></IconButton>
            <span className="px-1 tabular">Page {page} of {pages}</span>
            <IconButton label="Next page" disabled={page >= pages} onClick={() => st.set({ page: String(page + 1) })} className="disabled:opacity-40"><ChevronRight className="size-4" /></IconButton>
          </div>
        </div>
      )}
      <ConfirmDialog open={!!pending?.confirm} onClose={() => setPending(null)} onConfirm={() => pending && runBulk(pending)} title={pending?.label ?? ""} body={pending?.confirm?.replace("{n}", String(sel.size))} danger={pending?.danger} loading={busy} confirmLabel={pending?.label} />
    </div>
  );
}

/* tiny helpers used by column definitions */
export const useMemoCols = <T,>(cols: Col<T>[], deps: unknown[] = []) => useMemo(() => cols, deps); // eslint-disable-line react-hooks/exhaustive-deps
