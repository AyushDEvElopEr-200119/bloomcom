import { cloneElement, isValidElement, forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Loader2, SearchX, X, XCircle } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/app/store";
import { dropToast } from "@/app/toastSlice";
import { title as titleCase } from "@/lib/format";

export { clsx };

/* ---------- Button ---------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md"; loading?: boolean; icon?: ReactNode; to?: string };
const btn = (variant: string, size: string) => clsx(
  "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none select-none",
  size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm",
  variant === "primary" && "bg-ink text-bg hover:opacity-90 shadow-sm",
  variant === "secondary" && "bg-surface border border-line text-ink hover:bg-surface-2 shadow-[0_1px_2px_rgb(0_0_0/0.03)]",
  variant === "ghost" && "text-ink hover:bg-surface-2",
  variant === "danger" && "bg-red-600 text-white hover:bg-red-700",
);
export const Button = forwardRef<HTMLButtonElement, BtnProps>(({ variant = "secondary", size = "md", loading, icon, children, className, to, ...p }, ref) => {
  const inner = <>{loading ? <Loader2 className="size-4 animate-spin" /> : icon}{children}</>;
  if (to) return <Link to={to} className={clsx(btn(variant, size), className)}>{inner}</Link>;
  return <button ref={ref} type="button" className={clsx(btn(variant, size), className)} disabled={loading || p.disabled} {...p}>{inner}</button>;
});
export const IconButton = ({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => (
  <button type="button" aria-label={label} title={label} className={clsx("inline-grid place-items-center size-8 rounded-full text-muted hover:text-ink hover:bg-surface-2 transition-colors", className)} {...p}>{children}</button>
);

/* ---------- form fields ---------- */
const control = "w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:opacity-60 aria-[invalid=true]:border-red-500";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; prefix?: string }>(({ className, invalid, prefix, ...p }, ref) =>
  prefix ? (
    <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted text-sm">{prefix}</span><input ref={ref} aria-invalid={invalid || undefined} className={clsx(control, "h-10 pl-7", className)} {...p} /></div>
  ) : <input ref={ref} aria-invalid={invalid || undefined} className={clsx(control, "h-10", className)} {...p} />);
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(({ className, invalid, ...p }, ref) =>
  <textarea ref={ref} aria-invalid={invalid || undefined} className={clsx(control, "py-2 min-h-[84px]", className)} {...p} />);
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean; options: (string | { value: string | number; label: string })[]; placeholder?: string }>(({ className, invalid, options, placeholder, ...p }, ref) => (
  <div className="relative">
    <select ref={ref} aria-invalid={invalid || undefined} className={clsx(control, "h-10 appearance-none pr-8", className)} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map(o => typeof o === "string" ? <option key={o} value={o}>{titleCase(o)}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
  </div>
));
export function Field({ label, error, hint, children, required, className }: { label?: string; error?: string; hint?: ReactNode; children: ReactNode; required?: boolean; className?: string }) {
  const id = useId();
  return (
    <div className={clsx("flex flex-col gap-1.5", className)}>
      {label && <label htmlFor={id} className="text-[13px] font-semibold text-ink">{label}{required && <span className="text-red-500"> *</span>}</label>}
      {isValidElement(children) ? cloneElement(children as React.ReactElement<{ id?: string; "aria-describedby"?: string }>, { id, "aria-describedby": error || hint ? `${id}-d` : undefined }) : children}
      {error ? <p id={`${id}-d`} role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p> : hint ? <p id={`${id}-d`} className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <label className={clsx("inline-flex items-center gap-2.5 cursor-pointer select-none", disabled && "opacity-50 pointer-events-none")}>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={clsx("relative h-5 w-9 rounded-full transition-colors", checked ? "bg-[var(--series-1)]" : "bg-line")}>
        <span className={clsx("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
      </button>
      {label && <span className="text-sm">{label}</span>}
    </label>
  );
}
export const Checkbox = ({ checked, onChange, label, indeterminate }: { checked: boolean; onChange: (v: boolean) => void; label?: string; indeterminate?: boolean }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate; }, [indeterminate]);
  return <input ref={ref} type="checkbox" aria-label={label} checked={checked} onChange={e => onChange(e.target.checked)} className="size-4 rounded accent-[var(--series-1)] cursor-pointer" />;
};

/* ---------- layout bits ---------- */
export function Card({ title, actions, children, className, padded = true, subtitle }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={clsx("card", className)}>
      {(title || actions) && <header className="flex items-start justify-between gap-3 px-5 pb-2 pt-4"><div><h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>{subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}</div><div className="flex items-center gap-2">{actions}</div></header>}
      <div className={clsx(padded && (title || actions ? "px-5 pb-5 pt-2" : "p-5"))}>{children}</div>
    </section>
  );
}
export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {back && <Link to={back.to} className="mb-1 inline-block text-[13px] font-semibold text-muted hover:text-ink">← {back.label}</Link>}
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
export const Grid = ({ children, cols = 4, className }: { children: ReactNode; cols?: 2 | 3 | 4; className?: string }) => (
  <div className={clsx("grid gap-4", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-2 lg:grid-cols-3", cols === 4 && "sm:grid-cols-2 xl:grid-cols-4", className)}>{children}</div>
);
export const DL = ({ items }: { items: [ReactNode, ReactNode][] }) => (
  <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-2 text-sm">{items.map(([k, v], i) => <div key={i} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words">{v ?? "–"}</dd></div>)}</dl>
);

/* ---------- status badge ---------- */
const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300",
  red: "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300",
  gray: "bg-surface-2 text-muted ring-line",
  brand: "bg-[color-mix(in_oklab,var(--brand)_12%,transparent)] text-brand ring-[color-mix(in_oklab,var(--brand)_30%,transparent)]",
};
const STATUS_TONE: Record<string, keyof typeof TONES> = {
  // orders
  placed: "blue", payment_verified: "blue", confirmed: "violet", inventory_reserved: "violet", picking: "amber", packing: "amber", ready_to_ship: "amber",
  shipped: "blue", in_transit: "blue", out_for_delivery: "blue", delivered: "green", payment_reconciled: "green", cancelled: "gray", failed: "red", returned: "gray",
  // payments
  paid: "green", pending: "amber", refunded: "gray", partially_refunded: "violet", reconciled: "green", success: "green", completed: "green", processing: "blue",
  // generic
  published: "green", draft: "gray", archived: "gray", active: "green", inactive: "gray", live: "green", paused: "gray", expired: "gray", scheduled: "blue", sent: "green",
  approved: "green", rejected: "red", requested: "amber", pickup_scheduled: "blue", picked_up: "blue", received: "violet", qc_passed: "green", qc_failed: "red", replacement_shipped: "blue", closed: "gray",
  open: "amber", on_hold: "gray", resolved: "green", urgent: "red", high: "amber", normal: "gray", low: "gray", suspended: "red",
  created: "gray", exception: "red", rto: "red", low_stock: "amber", out: "red", in: "green", settled: "green", not_connected: "gray", test_mode: "amber", error: "red",
  invited: "gray", joined: "blue", ordered: "violet", rewarded: "green",
};
export function Badge({ children, tone, status, className }: { children?: ReactNode; tone?: keyof typeof TONES; status?: string; className?: string }) {
  const t = tone ?? (status ? STATUS_TONE[status] ?? "gray" : "gray");
  return <span className={clsx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap", TONES[t], className)}>{children ?? titleCase(status)}</span>;
}

/* ---------- overlays ---------- */
function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => { if (!open) return; const h = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [open, onClose]);
}
function useFocusTrap(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return; const prev = document.activeElement as HTMLElement | null;
    const el = ref.current; el?.querySelector<HTMLElement>("input,select,textarea,button:not([data-close])")?.focus();
    const h = (e: KeyboardEvent) => { if (e.key !== "Tab" || !el) return; const f = [...el.querySelectorAll<HTMLElement>("a,button,input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter(x => !x.hasAttribute("disabled")); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } };
    el?.addEventListener("keydown", h); document.body.style.overflow = "hidden";
    return () => { el?.removeEventListener("keydown", h); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open]);
  return ref;
}
export function Modal({ open, onClose, title, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" }) {
  useEscape(open, onClose); const ref = useFocusTrap(open);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} className={clsx("relative w-full max-h-[90vh] flex flex-col rounded-[22px] border border-line bg-surface shadow-2xl", size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : "max-w-xl")}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 className="text-base font-bold">{title}</h2><IconButton label="Close" data-close onClick={onClose}><X className="size-4" /></IconButton></header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>, document.body);
}
export function Drawer({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEscape(open, onClose); const ref = useFocusTrap(open);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" className={clsx("absolute right-0 top-0 flex h-full w-full flex-col border-l border-line bg-surface shadow-2xl", wide ? "max-w-2xl" : "max-w-lg")}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 className="text-base font-bold">{title}</h2><IconButton label="Close" data-close onClick={onClose}><X className="size-4" /></IconButton></header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>, document.body);
}
export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = "Confirm", danger, loading, children }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean; loading?: boolean; children?: ReactNode }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      {body && <p className="text-sm text-muted">{body}</p>}{children}
    </Modal>
  );
}

/* ---------- toasts ---------- */
export function Toaster() {
  const toasts = useAppSelector(s => s.toasts); const d = useAppDispatch();
  return createPortal(
    <div aria-live="polite" className="fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map(t => <ToastItem key={t.id} t={t} onClose={() => d(dropToast(t.id))} />)}
    </div>, document.body);
}
function ToastItem({ t, onClose }: { t: { tone: string; title: string; body?: string }; onClose: () => void }) {
  useEffect(() => { const id = setTimeout(onClose, t.tone === "error" ? 7000 : 4500); return () => clearTimeout(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const Icon = t.tone === "success" ? CheckCircle2 : t.tone === "error" ? XCircle : Info;
  return (
    <div role={t.tone === "error" ? "alert" : "status"} className="flex gap-3 rounded-2xl border border-line bg-surface p-3 shadow-lg">
      <Icon className={clsx("mt-0.5 size-5 shrink-0", t.tone === "success" ? "text-emerald-600" : t.tone === "error" ? "text-red-600" : "text-sky-600")} />
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{t.title}</p>{t.body && <p className="mt-0.5 text-[13px] text-muted">{t.body}</p>}</div>
      <IconButton label="Dismiss" className="size-6" onClick={onClose}><X className="size-3.5" /></IconButton>
    </div>
  );
}

/* ---------- tabs ---------- */
export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { key: T; label: ReactNode; count?: number }[]; value: T; onChange: (k: T) => void; className?: string }) {
  return (
    <div role="tablist" className={clsx("flex gap-1 overflow-x-auto border-b border-line", className)}>
      {tabs.map(t => (
        <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={clsx("relative -mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition-colors", value === t.key ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
          {t.label}{t.count !== undefined && <span className="rounded-full bg-surface-2 px-1.5 text-[11px] tabular">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- states ---------- */
export const Skeleton = ({ className }: { className?: string }) => <div className={clsx("animate-pulse rounded-md bg-surface-2", className)} />;
export const Spinner = ({ className }: { className?: string }) => <Loader2 className={clsx("size-5 animate-spin text-muted", className)} />;
export function Empty({ title = "Nothing here yet", body, action, icon }: { title?: string; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="grid size-11 place-items-center rounded-full bg-surface-2 text-muted">{icon ?? <SearchX className="size-5" />}</div>
      <p className="font-bold">{title}</p>{body && <p className="max-w-sm text-sm text-muted">{body}</p>}{action && <div className="mt-2">{action}</div>}
    </div>
  );
}
export function ErrorState({ error, retry }: { error?: unknown; retry?: () => void }) {
  const e = error as { status?: number | string; data?: { error?: string } } | undefined;
  const msg = e?.status === "FETCH_ERROR" ? "Can't reach the Bloom API. Start bloom-backend (npm run dev in bloom-backend) and try again." : e?.status === 403 ? e.data?.error ?? "You don't have permission to see this." : e?.data?.error ?? "Something went wrong loading this.";
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <div className="grid size-11 place-items-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10"><AlertTriangle className="size-5" /></div>
      <p className="font-bold">{e?.status === 403 ? "No access" : "Couldn't load"}</p><p className="max-w-sm text-sm text-muted">{msg}</p>
      {retry && e?.status !== 403 && <Button size="sm" onClick={retry}>Try again</Button>}
    </div>
  );
}
export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return <div className={clsx("flex gap-2 rounded-xl border px-3 py-2.5 text-[13px]", tone === "warn" ? "border-amber-300/60 bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" : "border-sky-300/60 bg-sky-50 text-sky-900 dark:bg-sky-500/10 dark:text-sky-200")}><Info className="mt-0.5 size-4 shrink-0" /><div>{children}</div></div>;
}

/* ---------- dropdown menu ---------- */
export function Menu({ trigger, items, align = "right" }: { trigger: (p: { onClick: () => void; "aria-expanded": boolean }) => ReactNode; items: ({ label: ReactNode; onClick?: () => void; to?: string; danger?: boolean; icon?: ReactNode } | "divider")[]; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false); const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false); document.addEventListener("mousedown", h); document.addEventListener("keydown", k); return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); }; }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger({ onClick: () => setOpen(o => !o), "aria-expanded": open })}
      {open && (
        <div role="menu" className={clsx("absolute z-40 mt-1 min-w-[200px] rounded-2xl border border-line bg-surface p-1.5 shadow-xl", align === "right" ? "right-0" : "left-0")}>
          {items.map((it, i) => it === "divider" ? <div key={i} className="my-1 border-t border-line" /> : it.to ? (
            <Link key={i} role="menuitem" to={it.to} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-surface-2">{it.icon}{it.label}</Link>
          ) : (
            <button key={i} role="menuitem" onClick={() => { setOpen(false); it.onClick?.(); }} className={clsx("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-surface-2", it.danger && "text-red-600")}>{it.icon}{it.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
