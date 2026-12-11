"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "./Store";
import Icon from "./Icon";
import { sendOtp, setPendingOtp, safeNext } from "@/lib/services/auth";
import { account } from "@/lib/services/account";
import { live } from "@/lib/data/live";

const PERKS = [
  ["truck", "Live order tracking", "Watch your parcel move on the map."],
  ["search", "Smart search", "Describe what you need, we find it."],
  ["heart", "Price watch", "Get told when saved items drop."],
];
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export default function Auth({ defaultMode }) {
  const { user, login, ready } = useStore();
  const router = useRouter();
  const sp = useSearchParams();
  const next = safeNext(sp.get("next"));
  const [mode, setMode] = useState(defaultMode || (sp.get("mode") === "signup" ? "signup" : "signin"));
  const [f, setF] = useState({ name: "", email: "", password: "", agree: false });
  const [err, setErr] = useState({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState("");

  useEffect(() => { if (ready && user && !busy) router.replace(next); }, [ready, user]); // already signed in

  const set = k => e => { setF(v => ({ ...v, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value })); setErr(x => ({ ...x, [k]: "" })); };
  const submit = e => {
    e.preventDefault();
    const x = {};
    if (mode === "signup" && f.name.trim().length < 2) x.name = "Enter your full name.";
    if (!emailOk(f.email.trim())) x.email = "Enter a valid email address.";
    if (f.password.length < (mode === "signup" ? 8 : 1)) x.password = mode === "signup" ? "Use at least 8 characters." : "Enter your password.";
    else if (mode === "signup" && live.on && !/\d/.test(f.password)) x.password = "Add at least one number.";
    if (mode === "signup" && !f.agree) x.agree = "Please accept the terms to continue.";
    setErr(x);
    if (Object.keys(x).length) return;
    setBusy(true); setFormErr("");
    const email = f.email.trim().toLowerCase();
    if (live.on) { // real account on the store's server
      (mode === "signup"
        ? account.signup({ name: f.name.trim(), email, password: f.password }).then(r => { setPendingOtp(email, "signup", r.devCode); router.push(`/verify-otp?purpose=signup&next=${encodeURIComponent(next)}`); })
        : account.login({ email, password: f.password }).then(u => { login(u); router.replace(next); })
      ).catch(e => { setFormErr(e.message); setBusy(false); });
      return;
    }
    setTimeout(() => {
      if (mode === "signup") { // new accounts confirm their email with a one-time code first
        sessionStorage.setItem("bloom:signup", JSON.stringify({ name: f.name.trim(), email }));
        sendOtp(email, "signup");
        router.push(`/verify-otp?purpose=signup&next=${encodeURIComponent(next)}`); return;
      }
      const name = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      login({ name, email });
      router.replace(next);
    }, 700);
  };
  const strength = Math.min(4, [/.{8,}/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(f.password)).length);

  return (
    <main className="auth">
      <aside className="auth-art">
        <img src="https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1200&q=75&auto=format&fit=crop" alt="" />
        <div className="auth-art-copy">
          <span className="eyebrow light"><i className="odot" />MEMBERS GET MORE</span>
          <h2>Shopping that knows you.</h2>
          <ul>{PERKS.map(([ic, t, d]) => <li key={t}><span><Icon name={ic} size={18} /></span><div><b>{t}</b><p>{d}</p></div></li>)}</ul>
        </div>
      </aside>

      <section className="auth-panel">
        <div className="auth-box">
          <div className="auth-tabs" role="tablist">
            {[["signin", "Sign in"], ["signup", "Create account"]].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? "on" : ""} onClick={() => { setMode(k); setErr({}); }}>{l}</button>
            ))}
            <i className="auth-tab-ind" style={{ transform: `translateX(${mode === "signup" ? 100 : 0}%)` }} />
          </div>

          <h1 className="auth-title">{mode === "signin" ? "Welcome back" : "Join in a minute"}</h1>
          <p className="muted">{mode === "signin" ? "Sign in to track orders and use smart search." : "Create an account to unlock tracking, smart search and price alerts."}</p>

          <form onSubmit={submit} noValidate key={mode}>
            {mode === "signup" && (
              <label className={`fld ${err.name ? "bad" : ""}`}><span>Full name</span>
                <input value={f.name} onChange={set("name")} autoComplete="name" placeholder="Priya Sharma" />
                {err.name && <em>{err.name}</em>}</label>
            )}
            <label className={`fld ${err.email ? "bad" : ""}`}><span>Email</span>
              <input type="email" value={f.email} onChange={set("email")} autoComplete="email" placeholder="you@example.com" />
              {err.email && <em>{err.email}</em>}</label>
            <label className={`fld ${err.password ? "bad" : ""}`}><span>Password {mode === "signin" && <Link href="/forgot-password" className="fld-link">Forgot?</Link>}</span>
              <div className="fld-pw">
                <input type={show ? "text" : "password"} value={f.password} onChange={set("password")} autoComplete={mode === "signin" ? "current-password" : "new-password"} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} />
                <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
              </div>
              {mode === "signup" && f.password && <div className={`pw-meter s${strength}`}><i /><i /><i /><i /><small>{["Too weak", "Weak", "Okay", "Good", "Strong"][strength]}</small></div>}
              {err.password && <em>{err.password}</em>}</label>
            {mode === "signup" && (
              <label className={`fld-check ${err.agree ? "bad" : ""}`}><input type="checkbox" checked={f.agree} onChange={set("agree")} /><span>I agree to the <Link href="/policies/terms" className="fld-link">Terms</Link> and <Link href="/policies/privacy" className="fld-link">Privacy policy</Link></span>
                {err.agree && <em>{err.agree}</em>}</label>
            )}
            {formErr && <p role="alert" className="small" style={{ color: "#d42b2b", margin: "0 0 4px" }}>{formErr}</p>}
            <button className="btn btn-dark full auth-go" disabled={busy}>{busy ? <span className="spin-dot" /> : mode === "signin" ? "Sign in" : "Create account"}</button>
          </form>

          <p className="auth-switch muted">{mode === "signin" ? "New here? " : "Already have an account? "}
            <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setErr({}); }}>{mode === "signin" ? "Create an account" : "Sign in"}</button></p>
          <p className="auth-note">{live.on ? "Your password is stored scrambled and never shown to anyone, including our staff." : "Demo site: your name and email stay in this browser only. Don't use a real password."}</p>
          <Link href="/" className="auth-back"><Icon name="arrow" size={14} /> Continue as guest</Link>
        </div>
      </section>
    </main>
  );
}

/* Shown on the home page to guests, in place of the member-only sections */
export function MemberTeaser() {
  const { user, ready } = useStore();
  if (!ready || user) return null;
  return (
    <section className="wrap shop-sec">
      <div className="teaser">
        <div>
          <span className="eyebrow"><i className="odot" />FOR MEMBERS</span>
          <h3>Track orders live and search by just describing what you need.</h3>
        </div>
        <div className="teaser-cta">
          <Link href="/login?mode=signup" className="btn btn-dark">Create account</Link>
          <Link href="/login" className="btn btn-outline">Sign in</Link>
        </div>
      </div>
    </section>
  );
}
