"use client";
/* Shared building blocks for Bloom pages. Styled in app/bloom.css with the existing tokens. */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Icon from "../Icon";
import { EmptyArt } from "../Store";

export const Eyebrow = ({ children, light }) => <span className={`eyebrow ${light ? "light" : ""}`}><i className="odot" />{children}</span>;

export function Breadcrumbs({ items }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map(([label, href], i) => <span key={label + i} className="crumb">
        {i > 0 && " / "}{href && i < items.length - 1 ? <Link href={href}>{label}</Link> : <span aria-current={i === items.length - 1 ? "page" : undefined}>{label}</span>}
      </span>)}
    </nav>
  );
}

export function PageHead({ eyebrow, title, sub, crumbs, actions, children }) {
  return (
    <div className="page-head">
      {crumbs && <Breadcrumbs items={crumbs} />}
      <div className="ph-row">
        <div>{eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}<h1 className="mega sm">{title}</h1>{sub && <p className="muted ph-sub">{sub}</p>}</div>
        {actions && <div className="ph-actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs-u" role="tablist">{tabs.map(t => { const [k, l] = Array.isArray(t) ? t : [t, t]; return <button key={k} role="tab" aria-selected={k === value} className={k === value ? "on" : ""} onClick={() => onChange(k)}>{l}</button>; })}</div>;
}

export function Modal({ open, onClose, title, children, footer, wide }) {
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const k = e => e.key === "Escape" && onClose?.();
    addEventListener("keydown", k); setTimeout(() => box.current?.querySelector("input,select,textarea,button")?.focus(), 50);
    return () => removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-ov" onClick={onClose}>
      <div ref={box} className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, body, confirm = "Confirm", tone = "dark", onConfirm, onClose, busy }) {
  return <Modal open={open} onClose={onClose} title={title}
    footer={<><button className="btn btn-outline sm" onClick={onClose}>Keep it</button><button className={`btn sm ${tone === "danger" ? "btn-danger" : "btn-dark"} ${busy ? "loading" : ""}`} disabled={busy} onClick={onConfirm}>{confirm}</button></>}>
    <p className="muted">{body}</p></Modal>;
}

export function Drawer({ open, onClose, title, side = "right", children, footer }) {
  return <>
    <div className={`cart-overlay ${open ? "show" : ""}`} onClick={onClose} />
    <aside className={`${side === "left" ? "filter-panel" : "cart-drawer"} ${open ? "show" : ""}`} aria-hidden={!open}>
      <div className="sheet-handle" />
      <div className="cart-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
      <div className="fp-body">{children}</div>
      {footer && <div className="cart-foot">{footer}</div>}
    </aside>
  </>;
}

export function usePaged(list, size = 12, deps = []) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), deps); // eslint-disable-line
  const pages = Math.max(1, Math.ceil(list.length / size));
  const cur = Math.min(page, pages);
  return { page: cur, pages, setPage, slice: list.slice((cur - 1) * size, cur * size), total: list.length, from: list.length ? (cur - 1) * size + 1 : 0, to: Math.min(cur * size, list.length) };
}
export function Pagination({ page, pages, setPage, from, to, total }) {
  if (total === 0) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n - page) <= 1);
  const go = n => { setPage(n); scrollTo({ top: 0, behavior: "smooth" }); };
  return (
    <nav className="pager" aria-label="Pagination">
      <span className="muted small">Showing {from}–{to} of {total}</span>
      {pages > 1 && <div className="pager-btns">
        <button disabled={page === 1} onClick={() => go(page - 1)} aria-label="Previous page"><Icon name="left" size={14} /></button>
        {nums.map((n, i) => <span key={n} style={{ display: "contents" }}>{i > 0 && n - nums[i - 1] > 1 && <span className="pager-gap">…</span>}<button className={n === page ? "on" : ""} aria-current={n === page ? "page" : undefined} onClick={() => go(n)}>{n}</button></span>)}
        <button disabled={page === pages} onClick={() => go(page + 1)} aria-label="Next page"><Icon name="arrow" size={14} /></button>
      </div>}
    </nav>
  );
}

export const SkeletonGrid = ({ n = 8 }) => Array.from({ length: n }, (_, i) => <div key={i} className="skel"><div className="sk-img" /><div className="sk-line" /><div className="sk-line short" /></div>);
export const SkeletonRows = ({ n = 3 }) => <div className="sk-rows">{Array.from({ length: n }, (_, i) => <div key={i} className="skel"><div className="sk-line" /><div className="sk-line short" /></div>)}</div>;

export function Empty({ art = "bag", title, body, action }) {
  return <div className="empty"><EmptyArt kind={art} />{title && <h2>{title}</h2>}{body && <p className="muted">{body}</p>}{action}</div>;
}

export const Pill = ({ tone = "info", children }) => <span className={`pill pill-${tone}`}>{children}</span>;

/* Re-renders every `ms` so time-based demo statuses stay live. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/* Minimal zod-backed form state: values, inline errors, and a submit guard. */
export function useForm(schema, initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const set = (k, v) => { setValues(x => ({ ...x, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };
  const bind = (k, fmt) => ({ name: k, value: values[k] ?? "", checked: typeof values[k] === "boolean" ? values[k] : undefined, onChange: e => set(k, e.target.type === "checkbox" ? e.target.checked : fmt ? fmt(e.target.value) : e.target.value) });
  const validate = () => {
    const r = schema.safeParse(values);
    if (r.success) { setErrors({}); return r.data; }
    const e = {}; r.error.issues.forEach(i => { const k = i.path[0]; if (!e[k]) e[k] = i.message; }); setErrors(e);
    setTimeout(() => document.querySelector(".fld.bad input, .fld.bad select, .fld.bad textarea")?.focus(), 0);
    return null;
  };
  const submit = fn => e => { e?.preventDefault(); const d = validate(); if (d) fn(d); };
  return { values, setValues, errors, setErrors, set, bind, submit, validate };
}

export function Field({ label, error, hint, children, aside, className = "" }) {
  return <label className={`fld ${error ? "bad" : ""} ${className}`}><span>{label}{aside}</span>{children}{hint && !error && <small className="muted">{hint}</small>}{error && <em role="alert">{error}</em>}</label>;
}
export const Input = ({ label, error, hint, aside, className, ...p }) => <Field label={label} error={error} hint={hint} aside={aside} className={className}><input aria-invalid={!!error} {...p} /></Field>;
export const Textarea = ({ label, error, hint, ...p }) => <Field label={label} error={error} hint={hint}><textarea aria-invalid={!!error} rows={4} {...p} /></Field>;
export const Select = ({ label, error, options, placeholder, ...p }) => <Field label={label} error={error}><select aria-invalid={!!error} {...p}>{placeholder && <option value="">{placeholder}</option>}{options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select></Field>;

/* Big selectable option rows (delivery speed, payment method, address). */
export function OptionCard({ checked, onSelect, title, sub, right, icon, name, disabled }) {
  return <label className={`opt-card ${checked ? "on" : ""} ${disabled ? "off" : ""}`}>
    <input type="radio" name={name} checked={checked} onChange={onSelect} disabled={disabled} />
    {icon && <span className="opt-ic"><Icon name={icon} size={18} /></span>}
    <div className="opt-txt"><b>{title}</b>{sub && <span className="muted small">{sub}</span>}</div>
    {right && <span className="opt-right">{right}</span>}
  </label>;
}

export function Stars({ value, size = 14, onChange }) {
  return <span className={`stars ${onChange ? "pick" : ""}`} role={onChange ? "radiogroup" : undefined} aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map(n => onChange
      ? <button type="button" key={n} onClick={() => onChange(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`}><Icon name="star" size={size} fill={n <= value ? "currentColor" : "none"} /></button>
      : <Icon key={n} name="star" size={size} fill={n <= Math.round(value) ? "currentColor" : "none"} />)}
  </span>;
}

/* Sort a list by "key:asc" or "key:desc". */
export function useSorted(list, initial) {
  const [sort, setSort] = useState(initial);
  const sorted = useMemo(() => { const [k, dir] = sort.split(":"); return [...list].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (dir === "desc" ? -1 : 1)); }, [list, sort]);
  return [sorted, sort, setSort];
}
