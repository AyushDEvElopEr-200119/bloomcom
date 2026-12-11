import { useEffect, useState, type ReactNode } from "react";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ImagePlus, Loader2, X } from "lucide-react";
import { useGetQuery, errorOf } from "@/app/api";
import { uploadImage, useToast } from "@/app/hooks";
import { Field, Input, Select, Textarea, Toggle, clsx } from "@/components/ui";

export type FieldDef = {
  name: string; label: string;
  type?: "text" | "email" | "url" | "number" | "money" | "percent" | "textarea" | "select" | "multiselect" | "tags" | "toggle" | "date" | "datetime" | "color" | "image";
  options?: (string | { value: string | number; label: string })[];
  optionsFrom?: { path: string; label: string; value?: string; params?: Record<string, string | number> };
  numeric?: boolean; // select whose values are numeric ids
  required?: boolean; min?: number; max?: number; maxLength?: number; pattern?: [RegExp, string];
  hint?: ReactNode; placeholder?: string; span?: 1 | 2; showIf?: (v: Record<string, any>) => boolean; uppercase?: boolean;
};

const NUM = ["number", "money", "percent"];
function fieldSchema(f: FieldDef) {
  if (f.type === "toggle") return z.boolean();
  if (f.type === "multiselect" || f.type === "tags") { const a = z.array(z.string()); return f.required ? a.min(1, "Pick at least one") : a; }
  let s = z.string().trim();
  if (f.maxLength) s = s.max(f.maxLength, `Keep it under ${f.maxLength} characters`);
  let out: z.ZodType<string> = s;
  out = out.refine(v => !f.required || v !== "", "Required");
  if (NUM.includes(f.type ?? "")) out = out.refine(v => v === "" || /^-?\d+(\.\d+)?$/.test(v), "Enter a number")
    .refine(v => v === "" || f.min === undefined || Number(v) >= f.min, `Must be at least ${f.min}`)
    .refine(v => v === "" || f.max === undefined || Number(v) <= f.max, `Must be at most ${f.max}`);
  if (f.type === "email") out = out.refine(v => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email");
  if (f.type === "url" || f.type === "image") out = out.refine(v => v === "" || /^https?:\/\/\S+$/.test(v), "Enter a full URL starting with https://");
  if (f.type === "color") out = out.refine(v => v === "" || /^#[0-9a-fA-F]{6}$/.test(v), "Use a hex colour like #E5487A");
  if (f.pattern) { const [re, msg] = f.pattern; out = out.refine(v => v === "" || re.test(v), msg); }
  return out;
}
export const schemaFor = (fields: FieldDef[]) => z.object(Object.fromEntries(fields.map(f => [f.name, fieldSchema(f)])));

/* API value → form value */
export function toValues(fields: FieldDef[], row: Record<string, any> = {}, defaults: Record<string, any> = {}) {
  const v: Record<string, any> = {};
  for (const f of fields) {
    const x = row[f.name] ?? defaults[f.name];
    if (f.type === "toggle") v[f.name] = x ?? false;
    else if (f.type === "multiselect" || f.type === "tags") v[f.name] = Array.isArray(x) ? x.map(String) : [];
    else if (f.type === "date") v[f.name] = x ? new Date(x).toISOString().slice(0, 10) : "";
    else if (f.type === "datetime") v[f.name] = x ? new Date(+new Date(x) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
    else v[f.name] = x == null ? "" : String(x);
  }
  return v;
}
/* form value → API body */
export function toBody(fields: FieldDef[], v: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const f of fields) {
    const x = v[f.name];
    if (f.showIf && !f.showIf(v)) continue;
    if (NUM.includes(f.type ?? "")) out[f.name] = x === "" ? null : Number(x);
    else if (f.type === "select" && f.numeric) out[f.name] = x === "" ? null : Number(x);
    else if (f.type === "multiselect" && f.numeric) out[f.name] = (x as string[]).map(Number);
    else if (f.type === "date" || f.type === "datetime") out[f.name] = x ? new Date(x).toISOString() : null;
    else if (f.type === "text" || f.type === "textarea" || f.type === "url" || f.type === "image" || !f.type) out[f.name] = x === "" && !f.required ? null : f.uppercase ? String(x).toUpperCase() : x;
    else out[f.name] = x;
  }
  return out;
}

function Options({ f, children }: { f: FieldDef; children: (opts: { value: string | number; label: string }[]) => ReactNode }) {
  const { data } = useGetQuery({ path: f.optionsFrom!.path, params: { pageSize: 200, ...f.optionsFrom!.params } }, { skip: !f.optionsFrom });
  const list = (data?.data ?? []).map((r: any) => ({ value: r[f.optionsFrom!.value ?? "id"], label: r[f.optionsFrom!.label] }));
  return <>{children(list)}</>;
}

function ImageField({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const [busy, setBusy] = useState(false); const toast = useToast();
  return (
    <div className="flex items-start gap-3">
      <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-surface-2">{value ? <img src={value} alt="" className="size-full object-cover" /> : <ImagePlus className="size-5 text-muted" />}</div>
      <div className="flex-1 space-y-2">
        <Input value={value} onChange={e => onChange(e.target.value)} placeholder="https://…" invalid={invalid} />
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-brand">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />} Upload image
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; setBusy(true); try { onChange(await uploadImage(file)); } catch (err) { toast.error("Upload failed", (err as Error).message); } finally { setBusy(false); e.target.value = ""; } }} />
        </label>
      </div>
    </div>
  );
}
function TagsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => { const t = draft.trim(); if (t && !value.includes(t)) onChange([...value, t]); setDraft(""); };
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1">
      {value.map(t => <span key={t} className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-1.5 py-0.5 text-xs font-semibold">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter(x => x !== t))}><X className="size-3" /></button></span>)}
      <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1)); }} onBlur={add} placeholder={value.length ? "" : "Type and press Enter"} className="min-w-[120px] flex-1 bg-transparent text-sm outline-none" />
    </div>
  );
}

export function FormFields({ fields, form }: { fields: FieldDef[]; form: UseFormReturn<any> }) {
  const values = form.watch(); const errs = form.formState.errors as Record<string, { message?: string }>;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.filter(f => !f.showIf || f.showIf(values)).map(f => (
        <Field key={f.name} label={f.type === "toggle" ? undefined : f.label} required={f.required} error={errs[f.name]?.message} hint={f.hint} className={clsx(f.span === 1 ? "" : "sm:col-span-2", (NUM.includes(f.type ?? "") || ["select", "date", "datetime", "color"].includes(f.type ?? "")) && f.span !== 2 && "sm:col-span-1")}>
          <Controller control={form.control} name={f.name} render={({ field }) => {
            const inv = !!errs[f.name];
            switch (f.type) {
              case "textarea": return <Textarea {...field} invalid={inv} placeholder={f.placeholder} rows={4} />;
              case "toggle": return <Toggle checked={!!field.value} onChange={field.onChange} label={f.label} />;
              case "select": return f.optionsFrom ? <Options f={f}>{o => <Select {...field} invalid={inv} options={o} placeholder={f.required ? "Choose…" : "None"} />}</Options> : <Select {...field} invalid={inv} options={f.options ?? []} placeholder={f.required ? "Choose…" : "None"} />;
              case "multiselect": return f.optionsFrom ? <Options f={f}>{o => <MultiSelect value={field.value} onChange={field.onChange} options={o} />}</Options> : <MultiSelect value={field.value} onChange={field.onChange} options={(f.options ?? []).map(o => (typeof o === "string" ? { value: o, label: o } : o))} />;
              case "tags": return <TagsInput value={field.value} onChange={field.onChange} />;
              case "image": return <ImageField value={field.value} onChange={field.onChange} invalid={inv} />;
              case "color": return <div className="flex gap-2"><input type="color" aria-label={`${f.label} picker`} value={/^#[0-9a-f]{6}$/i.test(field.value) ? field.value : "#000000"} onChange={e => field.onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-surface" /><Input {...field} invalid={inv} /></div>;
              case "money": return <Input {...field} inputMode="numeric" prefix="₹" invalid={inv} placeholder={f.placeholder} />;
              case "percent": return <Input {...field} inputMode="numeric" invalid={inv} placeholder={f.placeholder ?? "%"} />;
              case "number": return <Input {...field} inputMode="numeric" invalid={inv} placeholder={f.placeholder} />;
              case "date": return <Input {...field} type="date" invalid={inv} />;
              case "datetime": return <Input {...field} type="datetime-local" invalid={inv} />;
              default: return <Input {...field} type={f.type === "email" ? "email" : "text"} invalid={inv} placeholder={f.placeholder} className={f.uppercase ? "uppercase" : undefined} />;
            }
          }} />
        </Field>
      ))}
    </div>
  );
}
function MultiSelect({ value, onChange, options }: { value: string[]; onChange: (v: string[]) => void; options: { value: string | number; label: string }[] }) {
  return (
    <div className="max-h-48 overflow-y-auto rounded-lg border border-line p-1">
      {options.length === 0 && <p className="p-2 text-sm text-muted">No options</p>}
      {options.map(o => { const v = String(o.value); const on = value.includes(v); return (
        <label key={v} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2"><input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter(x => x !== v) : [...value, v])} className="accent-[var(--brand)]" />{o.label}</label>
      ); })}
    </div>
  );
}

/* Hook: builds an RHF form for field defs, maps server validation errors back onto fields. */
export function useFieldsForm(fields: FieldDef[], initial?: Record<string, any>, defaults?: Record<string, any>) {
  const form = useForm({ resolver: zodResolver(schemaFor(fields) as any), defaultValues: toValues(fields, initial, defaults), mode: "onTouched" });
  useEffect(() => { form.reset(toValues(fields, initial, defaults)); }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  const applyServerErrors = (e: unknown) => { const { fields: fe, message } = errorOf(e); let mapped = false; for (const [k, m] of Object.entries(fe)) if (fields.some(f => f.name === k)) { form.setError(k, { message: m }); mapped = true; } return { message, mapped }; };
  return { form, applyServerErrors };
}
