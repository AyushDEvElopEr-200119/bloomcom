import { forwardRef, useState, type ComponentProps, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { type LucideIcon, AlertCircle, ArrowRight, BarChart3, Boxes, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, ShoppingBag } from "lucide-react";
import { errorOf, useLoginMutation, useTwoFactorMutation } from "@/app/api";
import { useAppDispatch, useAppSelector } from "@/app/store";
import { signedIn } from "@/app/authSlice";
import { Field, Input } from "@/components/ui";
import { BloomMark } from "@/components/layout/BloomMark";

const schema = z.object({ email: z.string().trim().min(1, "Enter your email").email("Enter a valid email"), password: z.string().min(1, "Enter your password") });

const Alert = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">
    <AlertCircle className="mt-0.5 size-4 shrink-0" />{children}
  </p>
);

/* Input with a leading icon (and optional trailing button). Field passes id / aria-describedby straight to the <input>,
   so the label and error messages stay linked to it for screen readers. */
const IconInput = forwardRef<HTMLInputElement, ComponentProps<typeof Input> & { icon: LucideIcon; trailing?: ReactNode }>(({ icon: I, trailing, className, ...p }, ref) => (
  <div className="relative">
    <I aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-white/40" />
    <Input ref={ref} className={`h-12 rounded-2xl border-white/10 bg-white/[0.04] pl-11 text-[15px] text-white placeholder:text-white/30 focus:bg-white/[0.07] ${trailing ? "pr-12" : ""} ${className ?? ""}`} {...p} />
    {trailing}
  </div>
));

/* Brand-gradient submit button with its own spinner. */
const GlowButton = ({ loading, children }: { loading?: boolean; children: ReactNode }) => (
  <button type="submit" disabled={loading}
    className="group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-brand via-brand-3 to-brand-2 text-[15px] font-bold text-white shadow-[0_12px_40px_-12px_var(--brand)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-70">
    <span aria-hidden className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
    {loading ? <Loader2 className="size-5 animate-spin" /> : children}
  </button>
);

const CHIPS = [{ icon: ShoppingBag, label: "Orders" }, { icon: Boxes, label: "Inventory" }, { icon: BarChart3, label: "Reports & GST" }];

export default function Login() {
  const user = useAppSelector(s => s.auth.user); const d = useAppDispatch(); const nav = useNavigate(); const loc = useLocation();
  const [login, { isLoading }] = useLoginMutation(); const [verify, v] = useTwoFactorMutation();
  const [challenge, setChallenge] = useState<string | null>(null); const [code, setCode] = useState(""); const [err, setErr] = useState("");
  const [show, setShow] = useState(false); const [caps, setCaps] = useState(false);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });
  const to = (loc.state as { from?: string } | null)?.from ?? "/";
  if (user) return <Navigate to={to} replace />;

  const submit = form.handleSubmit(async vals => {
    setErr("");
    try {
      const r = await login(vals).unwrap();
      if (r.twoFactorRequired) { setChallenge(r.challenge); return; }
      d(signedIn(r)); nav(to, { replace: true });
    } catch (e) { setErr(errorOf(e).message); }
  });
  const submit2fa = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code from your authenticator app");
    try { const r = await verify({ challenge: challenge!, code }).unwrap(); d(signedIn(r)); nav(to, { replace: true }); } catch (e2) { setErr(errorOf(e2).message); }
  };
  const capsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  const errors = form.formState.errors;

  return (
    // "dark" scopes the dark colour tokens to this page only; the rest of the admin keeps the user's theme
    <div className="dark relative isolate flex min-h-full flex-col overflow-hidden bg-[#08070e] text-white">
      {/* background: drifting brand-coloured light, a faint grid, and a vignette */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="login-drift absolute -left-[10%] -top-[15%] size-[min(640px,80vw)] rounded-full bg-brand opacity-60 blur-[120px]" />
        <div className="login-drift absolute -right-[12%] top-[20%] size-[min(560px,75vw)] rounded-full bg-brand-3 opacity-45 blur-[120px] [animation-delay:-8s]" />
        <div className="login-drift absolute -bottom-[25%] left-[30%] size-[min(600px,80vw)] rounded-full bg-brand-2 opacity-40 blur-[130px] [animation-delay:-15s]" />
        <div className="absolute inset-0 [background-image:linear-gradient(rgb(255_255_255/0.045)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.045)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgb(0_0_0/0.55))]" />
      </div>

      <header className="flex items-center justify-between px-6 py-4 sm:px-10">
        <div className="flex items-center gap-2.5">
          <BloomMark className="size-8" />
          <span className="leading-tight"><b className="block text-lg font-extrabold tracking-tight">bloom</b><span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">Supervision</span></span>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/70 ring-1 ring-white/10 backdrop-blur sm:flex">
          <ShieldCheck className="size-3.5 text-emerald-400" />Secure staff area
        </span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-5 py-4">
        <div className="relative w-full max-w-[430px] rounded-[30px] bg-white/[0.045] p-8 shadow-[0_40px_120px_-30px_rgb(0_0_0/0.8)] ring-1 ring-white/10 backdrop-blur-2xl sm:px-10 sm:py-8">
          <div aria-hidden className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent" />

          {!challenge ? (
            <form onSubmit={submit} noValidate className="space-y-4">
              <div className="flex flex-col items-center text-center">
                <span className="relative grid size-16 place-items-center rounded-[20px] bg-white/[0.07] ring-1 ring-white/15">
                  <span aria-hidden className="absolute inset-0 rounded-[20px] bg-brand/40 blur-xl" />
                  <BloomMark className="relative size-9" />
                </span>
                <h1 className="mt-4 text-[28px] font-extrabold leading-tight tracking-tight">Welcome back</h1>
                <p className="mt-1.5 text-sm text-white/55">Sign in to run your store from one place.</p>
              </div>

              <Field label="Work email" error={errors.email?.message}>
                <IconInput icon={Mail} type="email" autoComplete="username" placeholder="you@company.com" invalid={!!errors.email} {...form.register("email")} />
              </Field>

              <Field label="Password" error={errors.password?.message}>
                <IconInput icon={Lock} type={show ? "text" : "password"} autoComplete="current-password" placeholder="Your password" invalid={!!errors.password} onKeyUp={capsCheck} onKeyDown={capsCheck} {...form.register("password")} trailing={
                  <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
                    className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-white/45 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40">
                    {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                  </button>} />
              </Field>
              {caps && <p className="-mt-3 text-xs font-medium text-amber-300">Caps Lock is on</p>}

              {err && <Alert>{err}</Alert>}

              <GlowButton loading={isLoading}>Sign in <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></GlowButton>

              <p className="text-center text-[13px] leading-relaxed text-white/45">Forgot your password? Ask a store owner to reset it from <span className="text-white/70">Staff › Team members</span>.</p>
            </form>
          ) : (
            <form onSubmit={submit2fa} className="space-y-5">
              <div className="flex flex-col items-center text-center">
                <span className="relative grid size-16 place-items-center rounded-[20px] bg-white/[0.07] ring-1 ring-white/15">
                  <span aria-hidden className="absolute inset-0 rounded-[20px] bg-emerald-400/30 blur-xl" />
                  <ShieldCheck className="relative size-8 text-emerald-300" />
                </span>
                <h1 className="mt-5 text-[26px] font-extrabold leading-tight tracking-tight">Two-step verification</h1>
                <p className="mt-1.5 text-sm text-white/55">Enter the 6-digit code from your authenticator app.</p>
              </div>
              <Field label="Verification code">
                <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} autoFocus
                  className="h-14 rounded-2xl border-white/10 bg-white/[0.04] text-center text-2xl font-bold tracking-[0.5em] text-white" />
              </Field>
              {err && <Alert>{err}</Alert>}
              <GlowButton loading={v.isLoading}>Verify</GlowButton>
              <button type="button" onClick={() => { setChallenge(null); setCode(""); setErr(""); }} className="w-full rounded-2xl py-2.5 text-sm font-semibold text-white/60 transition hover:bg-white/[0.06] hover:text-white">Back to sign in</button>
            </form>
          )}
        </div>

        <ul className="mt-6 flex flex-wrap justify-center gap-2.5">
          {CHIPS.map(({ icon: I, label }) => (
            <li key={label} className="flex items-center gap-1.5 rounded-full bg-white/[0.05] px-3.5 py-1.5 text-xs font-medium text-white/60 ring-1 ring-white/10 backdrop-blur"><I className="size-3.5" />{label}</li>
          ))}
        </ul>
      </main>

      <footer className="px-6 pb-5 text-center text-xs text-white/35 sm:px-10">© {new Date().getFullYear()} Bloom Supervision · Everything behind the store, in one place</footer>
    </div>
  );
}
