import { useSearchParams } from "react-router-dom";
import { Input, Select } from "@/components/ui";
export const RANGES = [{ value: "7d", label: "Last 7 days" }, { value: "30d", label: "Last 30 days" }, { value: "90d", label: "Last 90 days" }, { value: "12m", label: "Last 12 months" }, { value: "custom", label: "Custom range" }];
/* date range in the URL: ?range=30d or ?range=custom&from=&to= */
export function useRange(def = "30d") {
  const [sp, setSp] = useSearchParams();
  const range = sp.get("range") || def; const from = sp.get("from") || ""; const to = sp.get("to") || "";
  const params = range === "custom" && from ? { from, to: to || undefined } : { range };
  const set = (patch: Record<string, string>) => setSp(p => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k); return n; }, { replace: true });
  return { range, from, to, params, set };
}
export function RangePicker({ def }: { def?: string }) {
  const r = useRange(def);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label="Date range" className="h-9 w-44" value={r.range} onChange={e => r.set({ range: e.target.value })} options={RANGES} />
      {r.range === "custom" && <><Input aria-label="From date" type="date" className="w-40" value={r.from} max={r.to || undefined} onChange={e => r.set({ from: e.target.value })} /><Input aria-label="To date" type="date" className="w-40" value={r.to} min={r.from || undefined} onChange={e => r.set({ to: e.target.value })} /></>}
    </div>
  );
}
