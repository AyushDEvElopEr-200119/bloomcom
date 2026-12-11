import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronDown, ChevronsLeft, CornerDownLeft, ExternalLink, KeyRound, LogOut, Menu as MenuIcon, Moon, Search, Settings as SettingsIcon, Sun, X } from "lucide-react";
import { NAV, type NavSection } from "@/nav";
import { useAppDispatch } from "@/app/store";
import { signedOut } from "@/app/authSlice";
import { useGetQuery, useLogoutMutation, useSendMutation } from "@/app/api";
import { useCan, useMe } from "@/app/hooks";
import { IconButton, Menu, Modal, clsx } from "@/components/ui";
import { ago } from "@/lib/format";
import { BloomMark } from "./BloomMark";

const STOREFRONT_URL = "http://localhost:3000";

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); localStorage.setItem("sv:theme", dark ? "dark" : "light"); }, [dark]);
  return [dark, setDark] as const;
}
/* The store's brand colours (Settings › Branding) colour the Bloom logo; the admin keeps its own lavender accent. */
function useBrandColours() {
  const can = useCan();
  const { data } = useGetQuery({ path: "/settings/branding" }, { skip: !can("storefront:view") });
  useEffect(() => { if (!data) return; const r = document.documentElement.style; r.setProperty("--store-brand", data.primary); r.setProperty("--store-brand-2", data.secondary); r.setProperty("--store-brand-3", data.accent); }, [data]);
}

const isIn = (path: string, to: string) => (to === "/" ? path === "/" : path === to || path.startsWith(to + "/"));
function useSections() {
  const can = useCan();
  return useMemo(() => NAV.filter(s => can(s.perm)).map(s => ({ ...s, items: s.items?.filter(i => can(i.perm)) })), [can]);
}

export function AppShell() {
  const [panel, setPanel] = useState(() => localStorage.getItem("sv:panel") !== "0");
  const [mobile, setMobile] = useState(false); const [searchOpen, setSearchOpen] = useState(false);
  const [dark, setDark] = useTheme(); const loc = useLocation(); const sections = useSections();
  useBrandColours();
  useEffect(() => localStorage.setItem("sv:panel", panel ? "1" : "0"), [panel]);
  useEffect(() => setMobile(false), [loc.pathname]);
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); } }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, []);
  const active = sections.find(s => (s.to ? isIn(loc.pathname, s.to) : s.items?.some(i => isIn(loc.pathname, i.to))));

  return (
    <div className="flex min-h-full gap-3 p-0 lg:p-3">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
      {/* desktop: dark icon rail + white panel with the open section's pages */}
      <div className="no-print sticky top-3 hidden h-[calc(100vh-1.5rem)] shrink-0 gap-3 lg:flex">
        <Rail sections={sections} active={active} panel={panel} setPanel={setPanel} />
        {panel && active?.items && <SectionPanel s={active} onClose={() => setPanel(false)} />}
      </div>
      {/* mobile drawer */}
      {mobile && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobile(false)} />
          <aside className="absolute left-0 top-0 flex h-full w-[290px] flex-col bg-surface shadow-2xl">
            <div className="absolute right-3 top-3"><IconButton label="Close menu" onClick={() => setMobile(false)}><X className="size-4" /></IconButton></div>
            <MobileNav sections={sections} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setMobile(true)} onSearch={() => setSearchOpen(true)} dark={dark} setDark={setDark} />
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-8 pt-2 sm:px-6 lg:px-4"><Outlet /></main>
      </div>
      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

function Rail({ sections, active, panel, setPanel }: { sections: NavSection[]; active?: NavSection; panel: boolean; setPanel: (v: boolean) => void }) {
  const nav = useNavigate(); const loc = useLocation(); const d = useAppDispatch(); const [logout] = useLogoutMutation(); const can = useCan();
  const btn = "grid size-11 shrink-0 place-items-center rounded-2xl transition-colors";
  const open = (s: NavSection) => {
    if (s.to) { nav(s.to); return; }
    if (active?.label === s.label) { setPanel(!panel); return; }
    setPanel(true); if (!s.items?.some(i => isIn(loc.pathname, i.to))) nav(s.items![0].to);
  };
  return (
    <aside className="flex w-[72px] flex-col items-center gap-3">
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col items-center rounded-[28px] bg-[var(--rail)] py-4">
        <Link to="/" aria-label="Bloom Supervision home" className="mb-4 grid size-11 shrink-0 place-items-center rounded-2xl bg-white/95"><BloomMark className="size-7" /></Link>
        <ul className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto px-3">
          {sections.map(s => { const Icon = s.icon; const on = active?.label === s.label; return (
            <li key={s.label}>
              <button onClick={() => open(s)} aria-label={s.label} title={s.label} aria-current={on ? "page" : undefined} className={clsx(btn, on ? "bg-white text-[#16161a] shadow-sm" : "bg-[var(--rail-item)] text-white/70 hover:bg-white/15 hover:text-white")}><Icon className="size-[19px]" /></button>
            </li>
          ); })}
        </ul>
        <div className="mt-3 flex flex-col items-center gap-2 px-3">
          <button onClick={() => nav("/account")} aria-label="My account & security" title="My account & security" className={clsx(btn, "size-10 text-white/70 hover:bg-white/15 hover:text-white", isIn(loc.pathname, "/account") && "bg-white/15 text-white")}><KeyRound className="size-[18px]" /></button>
          {can("settings:view") && <button onClick={() => nav("/settings/general")} aria-label="Settings" title="Settings" className={clsx(btn, "size-10 text-white/70 hover:bg-white/15 hover:text-white")}><SettingsIcon className="size-[18px]" /></button>}
        </div>
      </nav>
      <button onClick={async () => { await logout().catch(() => {}); d(signedOut()); nav("/login"); }} aria-label="Sign out" title="Sign out" className="grid size-[72px] shrink-0 place-items-center rounded-[24px] bg-[var(--rail)] text-white/80 hover:text-white"><LogOut className="size-5" /></button>
    </aside>
  );
}

function SectionPanel({ s, onClose }: { s: NavSection; onClose: () => void }) {
  const loc = useLocation(); const Icon = s.icon;
  const current = s.items!.filter(i => isIn(loc.pathname, i.to)).sort((a, b) => b.to.length - a.to.length)[0]?.to;
  return (
    <aside className="card flex w-[220px] flex-col overflow-hidden" aria-label={`${s.label} pages`}>
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-4">
        <span className="grid size-8 place-items-center rounded-xl bg-surface-2"><Icon className="size-4" /></span>
        <b className="flex-1 text-[15px] font-semibold tracking-tight">{s.label}</b>
        <IconButton label="Hide panel" onClick={onClose}><ChevronsLeft className="size-4" /></IconButton>
      </div>
      <nav className="flex-1 overflow-y-auto px-2.5 py-2">
        {s.items!.map(i => <Link key={i.to} to={i.to} aria-current={current === i.to ? "page" : undefined} className={clsx("mb-0.5 block rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors", current === i.to ? "bg-[#16161a] text-white dark:bg-white dark:text-[#16161a]" : "text-muted hover:bg-surface-2 hover:text-ink")}>{i.label}</Link>)}
      </nav>
    </aside>
  );
}

function MobileNav({ sections }: { sections: NavSection[] }) {
  const loc = useLocation(); const act = sections.find(s => s.items?.some(i => isIn(loc.pathname, i.to)))?.label;
  const [open, setOpen] = useState<string | undefined>(act);
  return (
    <>
      <Link to="/" className="flex h-16 items-center gap-2.5 px-5"><BloomMark className="size-7" /><span className="leading-tight"><b className="block text-[17px] font-extrabold tracking-tight">bloom</b><span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Supervision</span></span></Link>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
        {sections.map(s => { const Icon = s.icon; const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-semibold";
          if (s.to) return <NavLink key={s.label} to={s.to} end className={({ isActive }) => clsx(item, isActive ? "bg-[#16161a] text-white dark:bg-white dark:text-[#16161a]" : "text-muted hover:bg-surface-2")}><Icon className="size-[18px]" />{s.label}</NavLink>;
          const on = open === s.label;
          return (
            <div key={s.label}>
              <button onClick={() => setOpen(on ? undefined : s.label)} aria-expanded={on} className={clsx(item, act === s.label ? "text-ink" : "text-muted hover:bg-surface-2")}><Icon className="size-[18px]" /><span className="flex-1 text-left">{s.label}</span><ChevronDown className={clsx("size-4 transition-transform", on && "rotate-180")} /></button>
              {on && <div className="mb-1 ml-6 border-l border-line pl-2">{s.items!.map(i => <NavLink key={i.to} to={i.to} end className={({ isActive }) => clsx("block rounded-lg px-3 py-1.5 text-[13.5px] font-medium", isActive ? "bg-surface-2 text-ink" : "text-muted hover:text-ink")}>{i.label}</NavLink>)}</div>}
            </div>
          );
        })}
      </nav>
    </>
  );
}

function TopBar({ onMenu, onSearch, dark, setDark }: { onMenu: () => void; onSearch: () => void; dark: boolean; setDark: (v: boolean) => void }) {
  const me = useMe(); const d = useAppDispatch(); const nav = useNavigate(); const [logout] = useLogoutMutation();
  const { data: notes } = useGetQuery({ path: "/notifications", params: { pageSize: 8 } }, { pollingInterval: 60000 });
  const [markRead] = useSendMutation();
  const round = "inline-grid size-11 place-items-center rounded-full bg-surface text-ink shadow-[var(--shadow)] border border-[var(--card-border)] hover:bg-surface-2 transition-colors";
  return (
    <header className="no-print sticky top-0 z-30 flex h-[72px] items-center gap-2 bg-bg/85 px-4 backdrop-blur sm:px-6 lg:top-3 lg:h-16 lg:px-4">
      <button aria-label="Open menu" className={clsx(round, "lg:hidden")} onClick={onMenu}><MenuIcon className="size-5" /></button>
      <div className="ml-auto flex items-center gap-2">
        <button onClick={onSearch} className="hidden h-11 items-center gap-2 rounded-full bg-surface pl-4 pr-2 text-sm text-muted shadow-[var(--shadow)] border border-[var(--card-border)] hover:bg-surface-2 md:flex" aria-label="Search">
          <Search className="size-4" /><span className="w-56 text-left">Search orders, products…</span><kbd className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold">Ctrl K</kbd>
        </button>
        <button onClick={onSearch} aria-label="Search" title="Search" className={clsx(round, "md:hidden")}><Search className="size-[18px]" /></button>
        <a href={STOREFRONT_URL} target="_blank" rel="noreferrer" aria-label="View store" title="View store" className={round}><ExternalLink className="size-[18px]" /></a>
        <button aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"} onClick={() => setDark(!dark)} className={round}>{dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}</button>
        <Menu trigger={p => <button aria-label={`Notifications${notes?.unread ? ` (${notes.unread} unread)` : ""}`} className={clsx(round, "relative")} {...p}><Bell className="size-[18px]" />{notes?.unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">{notes.unread}</span>}</button>}
          items={[
            ...((notes?.data ?? []).length ? (notes.data as any[]).map(n => ({ label: <span className="block max-w-[280px]"><span className={clsx("block text-[13px]", !n.read && "font-bold")}>{n.title}</span><span className="block truncate text-xs text-muted">{n.body} · {ago(n.createdAt)}</span></span>, onClick: () => n.href && nav(n.href) })) : [{ label: <span className="text-muted">No notifications</span> }]),
            "divider" as const,
            { label: "Mark all as read", onClick: () => markRead({ path: "/notifications/read", body: {} }) },
            { label: "See all notifications", to: "/notifications" },
          ]} />
        <Menu trigger={p => <button {...p} aria-label="Account menu" className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-[#cdc6f6] to-[#f3c9b4] p-[2px]"><span className="grid size-full place-items-center rounded-full bg-surface text-[13px] font-bold text-ink">{me?.name.split(" ").map(x => x[0]).join("").slice(0, 2)}</span></button>}
          items={[
            { label: <span className="block leading-tight"><span className="block text-[13px] font-bold">{me?.name}</span><span className="block text-xs text-muted">{me?.role} · {me?.email}</span></span> },
            "divider" as const,
            { label: "My account & security", icon: <KeyRound className="size-4" />, to: "/account" },
            { label: "Sign out", icon: <LogOut className="size-4" />, danger: true, onClick: async () => { await logout().catch(() => {}); d(signedOut()); nav("/login"); } },
          ]} />
      </div>
    </header>
  );
}

/* Ctrl+K: searches the API and also jumps to any page */
function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState(""); const [deb, setDeb] = useState(""); const [idx, setIdx] = useState(0); const nav = useNavigate(); const can = useCan();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { const id = setTimeout(() => setDeb(q), 200); return () => clearTimeout(id); }, [q]);
  useEffect(() => { if (open) { setQ(""); setIdx(0); setTimeout(() => inputRef.current?.focus(), 10); } }, [open]);
  const { data, isFetching } = useGetQuery({ path: "/search", params: { q: deb } }, { skip: deb.trim().length < 2 });
  const pages = NAV.filter(s => can(s.perm)).flatMap(s => (s.items ? s.items.filter(i => can(i.perm)).map(i => ({ type: "Page", title: `${s.label} › ${i.label}`, href: i.to })) : [{ type: "Page", title: s.label, href: s.to! }]))
    .filter(p => q && p.title.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
  const results = [...pages, ...(deb.trim().length >= 2 ? data?.results ?? [] : [])] as { type: string; title: string; subtitle?: string; href: string }[];
  const go = (href: string) => { onClose(); nav(href); };
  return (
    <Modal open={open} onClose={onClose} title="Search" size="md">
      <div className="-mx-5 -mt-4">
        <div className="flex items-center gap-2 border-b border-line px-4"><Search className="size-4 text-muted" />
          <input ref={inputRef} value={q} onChange={e => { setQ(e.target.value); setIdx(0); }} placeholder="Order number, product, SKU, customer, page…" aria-label="Search everything"
            onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); setIdx(i => Math.min(i + 1, results.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setIdx(i => Math.max(i - 1, 0)); } if (e.key === "Enter" && results[idx]) go(results[idx].href); }}
            className="h-12 flex-1 bg-transparent text-[15px] outline-none" />
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {q.length < 2 && <li className="px-3 py-6 text-center text-sm text-muted">Type at least 2 characters</li>}
          {q.length >= 2 && !isFetching && results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No results for “{q}”</li>}
          {results.map((r, i) => (
            <li key={r.type + r.href + i} role="option" aria-selected={i === idx}>
              <button onMouseEnter={() => setIdx(i)} onClick={() => go(r.href)} className={clsx("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left", i === idx && "bg-surface-2")}>
                <span className="w-16 shrink-0 text-[11px] font-bold uppercase tracking-wide text-muted">{r.type}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{r.title}</span>{r.subtitle && <span className="block truncate text-xs text-muted">{r.subtitle}</span>}</span>
                {i === idx && <CornerDownLeft className="size-3.5 text-muted" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
