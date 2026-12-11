"use client";
/* Forgot password, OTP, reset password and email verification.
   Connected: codes are made and checked by the backend and passwords are stored there (scrambled).
   Email isn't connected yet, so in test mode the code is shown on screen. Offline: all demo, nothing stored. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { useStore } from "./Store";
import Icon from "./Icon";
import { useForm, Input } from "./ui";
import { sendOtp, pendingOtp, checkOtp, clearOtp, nameFromEmail, setPendingOtp, safeNext } from "@/lib/services/auth";
import { account } from "@/lib/services/account";
import { live } from "@/lib/data/live";
const errText = { color: "#d42b2b", fontStyle: "normal" };

export function AuthShell({ eyebrow, title, sub, children }) {
  return (
    <main className="auth">
      <aside className="auth-art">
        <img src="https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1200&q=75&auto=format&fit=crop" alt="" />
        <div className="auth-art-copy"><span className="eyebrow light"><i className="odot" />{eyebrow}</span><h2>Shopping that knows you.</h2></div>
      </aside>
      <section className="auth-panel"><div className="auth-box">
        <h1 className="auth-title">{title}</h1>{sub && <p className="muted">{sub}</p>}
        {children}
        <Link href="/login" className="auth-back"><Icon name="left" size={14} /> Back to sign in</Link>
      </div></section>
    </main>
  );
}

const DemoCode = ({ code }) => code ? <div className="demo-note" role="status"><Icon name="lock" size={16} /><span>{live.on ? <><b>Test mode:</b> email isn't connected yet, so the code is shown here: </> : <><b>Demo:</b> no email is sent. Your code is </>}<b>{code}</b>.</span></div> : null;

export function ForgotPassword() {
  const router = useRouter();
  const { values, errors, bind, submit } = useForm(z.object({ email: z.string().trim().email("Enter a valid email address.") }), { email: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const send = d => {
    setBusy(true); setErr("");
    if (live.on) return account.forgot(d.email.toLowerCase()).then(r => { setPendingOtp(d.email.toLowerCase(), "reset", r.devCode); router.push("/verify-otp?purpose=reset"); }).catch(e => { setErr(e.message); setBusy(false); });
    setTimeout(() => { sendOtp(d.email, "reset"); router.push("/verify-otp?purpose=reset"); }, 600);
  };
  return (
    <AuthShell eyebrow="ACCOUNT RECOVERY" title="Forgot your password?" sub="Enter the email you signed up with and we'll send a 6-digit code.">
      <form className="form" style={{ marginTop: 26 }} noValidate onSubmit={submit(send)}>
        <Input label="Email" type="email" autoComplete="email" placeholder="you@example.com" error={errors.email} {...bind("email")} />
        {err && <em className="small" role="alert" style={errText}>{err}</em>}
        {live.on && <p className="muted small">If there's an account with this email, a code is on its way.</p>}
        <button className="btn btn-dark full auth-go" disabled={busy}>{busy ? <span className="spin-dot" /> : "Send code"}</button>
      </form>
    </AuthShell>
  );
}

export function VerifyOtp() {
  const sp = useSearchParams(); const router = useRouter(); const { login } = useStore();
  const purpose = sp.get("purpose") || "signup", next = safeNext(sp.get("next"));
  const [digits, setDigits] = useState(Array(6).fill(""));
  const [err, setErr] = useState(""); const [pending, setPending] = useState(null); const [wait, setWait] = useState(30); const [busy, setBusy] = useState(false);
  const refs = useRef([]);
  useEffect(() => { setPending(pendingOtp()); refs.current[0]?.focus(); }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const setAt = (i, v) => {
    const d = v.replace(/\D/g, ""); if (!d && v) return;
    const n = [...digits];
    if (d.length > 1) { d.slice(0, 6 - i).split("").forEach((c, k) => n[i + k] = c); setDigits(n); refs.current[Math.min(5, i + d.length)]?.focus(); }
    else { n[i] = d; setDigits(n); if (d && i < 5) refs.current[i + 1]?.focus(); }
    setErr("");
  };
  const verify = e => {
    e.preventDefault(); const code = digits.join("");
    if (code.length < 6) return setErr("Enter all 6 digits.");
    if (pending.remote) {
      setBusy(true);
      return account.verify({ email: pending.target, purpose, code }).then(r => {
        clearOtp();
        if (purpose === "signup") { login(r.user); router.replace(next); }
        else { sessionStorage.setItem("bloom:reset", JSON.stringify({ email: pending.target, token: r.resetToken })); router.replace("/reset-password"); }
      }).catch(e => { setErr(e.message); setBusy(false); });
    }
    const bad = checkOtp(code); if (bad) return setErr(bad);
    setBusy(true); clearOtp();
    setTimeout(() => {
      if (purpose === "signup") { const s = JSON.parse(sessionStorage.getItem("bloom:signup") || "{}"); sessionStorage.removeItem("bloom:signup"); login({ name: s.name || nameFromEmail(pending.target), email: pending.target, emailVerified: true }); router.replace(next); }
      else if (purpose === "reset") { sessionStorage.setItem("bloom:reset", pending.target); router.replace("/reset-password"); }
    }, 500);
  };
  const resend = async () => {
    if (!pending) return;
    if (pending.remote) {
      if (pending.purpose !== "reset") return router.push("/login?mode=signup"); // sign-up codes are re-sent by signing up again
      try { const r = await account.forgot(pending.target); setPendingOtp(pending.target, "reset", r.devCode); setPending(pendingOtp()); setDigits(Array(6).fill("")); setWait(30); setErr(""); } catch (e) { setErr(e.message); }
      return;
    }
    sendOtp(pending.target, pending.purpose); setPending(pendingOtp()); setDigits(Array(6).fill("")); setWait(30); refs.current[0]?.focus();
  };
  if (pending === null) return <AuthShell eyebrow="VERIFY" title="No code requested" sub="Start again to get a new verification code."><Link href={purpose === "reset" ? "/forgot-password" : "/register"} className="btn btn-dark">Start again</Link></AuthShell>;
  return (
    <AuthShell eyebrow="VERIFY" title="Enter the code" sub={<>We sent a 6-digit code to <b>{pending.target}</b>.</>}>
      <form className="form" style={{ marginTop: 26 }} onSubmit={verify} noValidate>
        <DemoCode code={pending.code} />
        <div className={`otp ${err ? "bad" : ""}`} role="group" aria-label="6-digit code">
          {digits.map((d, i) => <input key={i} ref={el => refs.current[i] = el} value={d} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={6} aria-label={`Digit ${i + 1}`}
            onChange={e => setAt(i, e.target.value)} onKeyDown={e => { if (e.key === "Backspace" && !digits[i] && i) refs.current[i - 1]?.focus(); }} />)}
        </div>
        {err && <em className="small" role="alert" style={{ color: "#d42b2b", fontStyle: "normal" }}>{err}</em>}
        <button className="btn btn-dark full auth-go" disabled={busy}>{busy ? <span className="spin-dot" /> : "Verify"}</button>
        <p className="muted small" style={{ textAlign: "center" }}>Didn't get it? {wait > 0 ? <>Resend in {wait}s</> : <button type="button" className="link-btn" onClick={resend}>{pending.remote && pending.purpose !== "reset" ? "Start again" : "Resend code"}</button>}</p>
      </form>
    </AuthShell>
  );
}

const pwSchema = z.object({
  password: z.string().min(8, "Use at least 8 characters.").regex(/\d/, "Add at least one number."),
  confirm: z.string(),
}).refine(d => d.password === d.confirm, { message: "Passwords don't match.", path: ["confirm"] });

export function ResetPassword() {
  const router = useRouter(); const { notify, login } = useStore();
  const [email, setEmail] = useState(undefined); const [token, setToken] = useState(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const { errors, bind, submit } = useForm(pwSchema, { password: "", confirm: "" });
  const [show, setShow] = useState(false);
  useEffect(() => {
    const v = sessionStorage.getItem("bloom:reset");
    try { const j = JSON.parse(v); if (j?.token) { setEmail(j.email); setToken(j.token); return; } } catch {}
    setEmail(v);
  }, []);
  const save = d => {
    if (!token) { sessionStorage.removeItem("bloom:reset"); notify("Password updated. Sign in with your new password."); return router.replace("/login"); }
    setBusy(true); setErr("");
    account.reset(token, d.password).then(u => { sessionStorage.removeItem("bloom:reset"); login({ ...u, silent: true }); notify("Password updated. You're signed in."); router.replace("/account"); })
      .catch(e => { setErr(e.message); setBusy(false); });
  };
  if (email === undefined) return null;
  if (!email) return <AuthShell eyebrow="ACCOUNT RECOVERY" title="Link expired" sub="Verify your email again to reset your password."><Link href="/forgot-password" className="btn btn-dark">Reset password</Link></AuthShell>;
  return (
    <AuthShell eyebrow="ACCOUNT RECOVERY" title="Set a new password" sub={<>For <b>{email}</b>.</>}>
      <form className="form" style={{ marginTop: 26 }} noValidate onSubmit={submit(save)}>
        <Input label="New password" type={show ? "text" : "password"} autoComplete="new-password" error={errors.password} hint="At least 8 characters, including a number." {...bind("password")}
          aside={<button type="button" className="fld-link link-btn" onClick={() => setShow(s => !s)}>{show ? "Hide" : "Show"}</button>} />
        <Input label="Confirm password" type={show ? "text" : "password"} autoComplete="new-password" error={errors.confirm} {...bind("confirm")} />
        {err && <em className="small" role="alert" style={errText}>{err}</em>}
        <p className="auth-note">{token ? "You'll be signed out on your other devices." : "Demo: passwords are checked here and never stored."}</p>
        <button className="btn btn-dark full auth-go" disabled={busy}>{busy ? <span className="spin-dot" /> : "Update password"}</button>
      </form>
    </AuthShell>
  );
}

export function VerifyEmail() {
  const { user, login, ready, notify } = useStore(); const router = useRouter();
  const [code, setCode] = useState(null); const [v, setV] = useState(""); const [err, setErr] = useState("");
  useEffect(() => { if (ready && !user) router.replace("/login?next=/verify-email"); }, [ready, user]); // eslint-disable-line
  if (!user) return null;
  if (user.emailVerified) return <AuthShell eyebrow="VERIFIED" title="Email verified" sub={<><b>{user.email}</b> is confirmed. You'll get order updates there.</>}><Link href="/account" className="btn btn-dark">Go to my account</Link></AuthShell>;
  return (
    <AuthShell eyebrow="VERIFY EMAIL" title="Confirm your email" sub={<>We'll send a code to <b>{user.email}</b>.</>}>
      <div className="form" style={{ marginTop: 26 }}>
        {!code ? <button className="btn btn-dark full auth-go" onClick={() => user.account
            ? account.emailCode().then(r => setCode(r.devCode || "sent")).catch(e => setErr(e.message))
            : setCode(sendOtp(user.email, "email"))}>Send verification code</button> : <>
          <DemoCode code={code === "sent" ? null : code} />
          <form className="form" onSubmit={e => { e.preventDefault();
            if (user.account) return account.verify({ email: user.email, purpose: "email", code: v }).then(r => { login({ ...r.user, silent: true }); notify("Email verified"); }).catch(x => setErr(x.message));
            const bad = checkOtp(v); if (bad) return setErr(bad); clearOtp(); login({ ...user, emailVerified: true, silent: true }); notify("Email verified"); }}>
            <Input label="6-digit code" inputMode="numeric" maxLength={6} value={v} onChange={e => { setV(e.target.value.replace(/\D/g, "")); setErr(""); }} error={err} />
            <button className="btn btn-dark full auth-go">Verify email</button>
          </form></>}
      </div>
    </AuthShell>
  );
}
