"use client";
import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore, EmptyArt } from "./Store";
import Icon from "./Icon";
import { BloomMark } from "./Logo";
import AddressForm, { fmtAddress } from "./AddressForm";
import { CouponBox, savedCoupon } from "./CartPage";
import { Modal, OptionCard, Input, Select } from "./ui";
import { inr } from "@/lib/products";
import { getCoupon } from "@/lib/services/catalog";
import { DELIVERY, PAYMENTS, CHECKOUT, priceOrder, couponError } from "@/lib/services/orders";
import { emailOk } from "@/lib/services/auth";
import { live, deliveryOptions } from "@/lib/data/live";
import { addresses as addrSvc, points as ptsSvc, useDb } from "@/lib/services/account";

const steps = ["Address", "Delivery", "Payment", "Review"];
const BANKS = ["HDFC Bank", "ICICI Bank", "State Bank of India", "Axis Bank", "Kotak Mahindra Bank"];
const WALLETS = ["Paytm", "PhonePe", "Amazon Pay", "Mobikwik"];
const eta = d => { const a = new Date(Date.now() + d.days[0] * 864e5), b = new Date(Date.now() + d.days[1] * 864e5), f = x => x.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }); return d.days[0] === d.days[1] ? f(a) : `${f(a)} – ${f(b)}`; };

/* Demo checkout: no real payment is taken and card numbers are never stored (only the last 4 digits). */
export default function CheckoutClient() {
  const { items, total, ready, user } = useStore();
  const router = useRouter();
  const book = useDb("addresses") || [];
  const ptsLocal = ptsSvc.balance(useDb("points") || []);
  const ptsCfg = useDb("pointsCfg");
  // connected: points live in the customer's account (earned when an order is delivered); guests can't use them
  const pts = live.on ? (user?.account && ptsCfg?.enabled !== false ? Math.max(0, ptsLocal) : 0) : ptsLocal;
  const [email, setEmail] = useState("");
  const [step, setStep] = useState(0);
  const [addrId, setAddrId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [delivery, setDelivery] = useState("std");
  const [slot, setSlot] = useState("");
  const [method, setMethod] = useState("card");
  const [card, setCard] = useState({ num: "", name: "", exp: "", cvv: "" });
  const [upi, setUpi] = useState(""); const [bank, setBank] = useState(""); const [wallet, setWallet] = useState("");
  const [flip, setFlip] = useState(false);
  const [usePts, setUsePts] = useState(false);
  const [fail, setFail] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setCode(savedCoupon()), []);
  useEffect(() => { if (user?.account) setEmail(user.email); else if (user?.email) setEmail(e => e || user.email); }, [user]);
  useEffect(() => { if (!addrId && book.length) setAddrId((book.find(a => a.def) || book[0]).id); }, [book, addrId]);
  // delivery options come from the shipping zone that covers the chosen address (Supervision › Shipping)
  const dOpts = live.on ? deliveryOptions(book.find(a => a.id === addrId)) : DELIVERY;
  useEffect(() => { if (dOpts.length && !dOpts.some(d => d.id === delivery)) setDelivery(dOpts[0].id); }, [dOpts, delivery]);

  if (!ready) return <main className="wrap checkout" />;
  if (!items.length) return <main className="wrap empty page-empty"><EmptyArt kind="bag" /><h2>Your bag is empty</h2><p className="muted">Add something you love, then come back to check out.</p><Link href="/shop" className="btn btn-dark">Keep shopping</Link></main>;

  const addr = book.find(a => a.id === addrId);
  const coupon = getCoupon(code); const cValid = coupon && !couponError(coupon, total);
  const dOpt = dOpts.find(d => d.id === delivery) || dOpts[0];
  const pr = priceOrder({ items, delivery: dOpt, payment: method, coupon: cValid ? coupon : null, points: usePts ? pts : 0 });
  const pm = PAYMENTS.find(p => p.id === method);
  const codByMethod = dOpt?.cod === false;
  const codOff = !CHECKOUT.codEnabled || total > CHECKOUT.codMax || codByMethod;
  const codMaxText = inr(CHECKOUT.codMax);

  const fmtNum = v => v.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
  const fmtExp = v => v.replace(/\D/g, "").slice(0, 4).replace(/(\d{2})(\d)/, "$1/$2");
  const expOk = e => { const [m, y] = e.split("/").map(Number); if (!m || m > 12 || !y) return false; return new Date(2000 + y, m) > new Date(); };
  const payError = () => {
    if (method === "card") { if (card.num.replace(/\s/g, "").length !== 16) return "Enter the 16-digit card number."; if (!card.name.trim()) return "Enter the name on the card."; if (!expOk(card.exp)) return "Enter a valid expiry date in the future."; if (card.cvv.length < 3) return "Enter the 3-digit CVV."; }
    if (method === "upi" && !/^[\w.-]{2,}@[a-z]{2,}$/i.test(upi)) return "Enter a valid UPI ID, like name@bank.";
    if (method === "net" && !bank) return "Choose your bank.";
    if (method === "wallet" && !wallet) return "Choose a wallet.";
    if (method === "cod" && codByMethod) return `Cash on delivery isn't available with ${dOpt.label} delivery.`;
    if (method === "cod" && codOff) return CHECKOUT.codEnabled ? `Cash on delivery is available for orders up to ${codMaxText}.` : "Cash on delivery isn't available right now.";
    return "";
  };
  const next = () => {
    setErr("");
    if (step === 0 && !addr) return setErr("Choose or add a delivery address.");
    if (step === 0 && !dOpts.length) return setErr("We don't deliver to this address yet. Choose another address.");
    if (step === 1 && delivery === "sch" && !slot) return setErr("Pick a delivery day.");
    if (step === 2) { const e = payError(); if (e) return setErr(e); }
    setStep(s => s + 1); scrollTo({ top: 0, behavior: "smooth" });
  };
  const payLabel = method === "card" ? `Card ending ${card.num.slice(-4)}` : method === "upi" ? `UPI · ${upi}` : method === "net" ? `Net banking · ${bank}` : method === "wallet" ? `Wallet · ${wallet}` : "Cash on delivery";
  const place = () => {
    if (live.on && !emailOk(email)) return setErr("Enter the email address for order updates.");
    setBusy(true);
    const pending = { address: addr, delivery: { id: dOpt.id, label: dOpt.label, eta: delivery === "sch" ? slot : eta(dOpt) }, payment: { method, label: payLabel, last4: method === "card" ? card.num.slice(-4) : undefined }, last4: method === "card" ? card.num.slice(-4) : undefined, coupon: cValid ? coupon.code : null, ...pr, simulateFail: fail, email: live.on ? email.trim().toLowerCase() : undefined };
    sessionStorage.removeItem("bloom:placed");
    sessionStorage.setItem("bloom:pending", JSON.stringify(pending));
    router.push("/checkout/processing");
  };
  const days = Array.from({ length: 6 }, (_, i) => new Date(Date.now() + (i + 2) * 864e5).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }));

  return (
    <main className="wrap checkout">
      <h1 className="mega sm">Checkout</h1>
      <div className="stepper">{steps.map((s, i) => <button key={s} disabled={i > step} onClick={() => setStep(i)} className={i < step ? "done" : i === step ? "on" : ""}><span>{i < step ? <Icon name="check" size={14} /> : i + 1}</span>{s}</button>)}<i className="step-fill" style={{ width: `${step / (steps.length - 1) * 100}%` }} /></div>
      <div className="co-grid">
        <div className="co-main" key={step}>
          {step === 0 && <div className="co-form">
            <h3>Delivery address</h3>
            {book.length > 0 ? <div className="opts">{book.map(a => <OptionCard key={a.id} name="addr" checked={addrId === a.id} onSelect={() => setAddrId(a.id)} icon="pin" title={<>{a.name} <span className="pill pill-mute" style={{ marginLeft: 6 }}>{a.label}</span></>} sub={`${fmtAddress(a)} · ${a.phone}`} />)}</div>
              : <AddressForm saveLabel="Use this address" onSave={a => { Promise.resolve(addrSvc.save({ ...a, def: true })).then(x => { setAddrId(x?.id ?? null); setErr(""); }).catch(e => setErr(e.message)); }} />}
            {book.length > 0 && <button className="link-btn" onClick={() => setAdding(true)}><Icon name="plus" size={14} /> Add a new address</button>}
          </div>}
          {step === 1 && <div className="co-form">
            <h3>Delivery speed</h3>
            {!dOpts.length && <p role="alert" style={{ color: "#d42b2b" }}>We don't deliver to this address yet. Choose another address.</p>}
            <div className="opts">{dOpts.map(d => { const fee = d.freeOver != null && total >= d.freeOver ? 0 : d.fee; return <OptionCard key={d.id} name="del" checked={delivery === d.id} onSelect={() => setDelivery(d.id)} icon="truck" title={d.label} sub={d.id === "sch" ? "Choose a day that suits you" : `Arrives ${eta(d)}`} right={fee ? inr(fee) : "Free"} />; })}</div>
            {delivery === "sch" && <div><p className="small" style={{ fontWeight: 600, marginBottom: 8 }}>Pick a day</p><div className="sizes">{days.map(d => <button key={d} className={slot === d ? "on" : ""} onClick={() => setSlot(d)}>{d}</button>)}</div></div>}
          </div>}
          {step === 2 && <div className="co-form">
            <h3>Payment method</h3>
            <div className="opts">{PAYMENTS.map(p => <OptionCard key={p.id} name="pay" checked={method === p.id} onSelect={() => { setMethod(p.id); setErr(""); }} icon={p.icon} title={p.label} disabled={p.id === "cod" && codOff}
              sub={p.id === "cod" ? (codByMethod ? `Not available with ${dOpt.label} delivery` : codOff ? (CHECKOUT.codEnabled ? `Not available above ${codMaxText}` : "Not available right now") : `${inr(CHECKOUT.codFee)} handling fee`) : p.id === "upi" ? "Google Pay, PhonePe, BHIM and more" : null} />)}</div>
            <p className="muted small"><Icon name="lock" size={14} /> Demo only: no payment is taken and payment details aren’t saved.</p>
            {method === "card" && <>
              <div className="co-card-wrap"><div className={`co-card ${flip ? "flip" : ""}`}>
                <div className="cc-front"><div className="chip-gold" /><div className="card-num">{(card.num || "•••• •••• •••• ••••").padEnd(19, "•")}</div>
                  <div className="card-foot"><span>{(card.name || "YOUR NAME").toUpperCase()}<br /><small>VALID {card.exp || "MM/YY"}</small></span><BloomMark size={40} /></div></div>
                <div className="cc-back"><div className="mag" /><div className="cvv-box">{card.cvv.replace(/./g, "•") || "CVV"}</div></div>
              </div></div>
              <label className="field"><input placeholder=" " value={card.num} inputMode="numeric" autoComplete="off" onChange={e => setCard({ ...card, num: fmtNum(e.target.value) })} /><span>Card number</span></label>
              <label className="field"><input placeholder=" " value={card.name} autoComplete="off" onChange={e => setCard({ ...card, name: e.target.value })} /><span>Name on card</span></label>
              <div className="row2"><label className="field"><input placeholder=" " value={card.exp} inputMode="numeric" autoComplete="off" onChange={e => setCard({ ...card, exp: fmtExp(e.target.value) })} /><span>Expiry (MM/YY)</span></label>
                <label className="field"><input placeholder=" " value={card.cvv} type="password" inputMode="numeric" autoComplete="off" onFocus={() => setFlip(true)} onBlur={() => setFlip(false)} onChange={e => setCard({ ...card, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) })} /><span>CVV</span></label></div>
            </>}
            {method === "upi" && <Input label="UPI ID" placeholder="yourname@okbank" value={upi} onChange={e => setUpi(e.target.value.trim())} hint="You'll approve the payment in your UPI app." />}
            {method === "net" && <Select label="Bank" placeholder="Choose your bank" options={BANKS} value={bank} onChange={e => setBank(e.target.value)} />}
            {method === "wallet" && <div className="sizes">{WALLETS.map(w => <button key={w} className={wallet === w ? "on" : ""} onClick={() => setWallet(w)}>{w}</button>)}</div>}
            {pts > 0 && <label className="fld-check"><input type="checkbox" checked={usePts} onChange={e => setUsePts(e.target.checked)} /><span>Use my Bloom points ({pts} available, 1 point = ₹1)</span></label>}
            <label className="fld-check demo-note" style={{ alignItems: "center" }}><input type="checkbox" checked={fail} onChange={e => setFail(e.target.checked)} /><span><b>Demo:</b> simulate a failed payment</span></label>
          </div>}
          {step === 3 && <div className="co-form">
            <h3>Review your order</h3>
            <div className="review-box"><b>Deliver to</b><p>{addr.name}, {fmtAddress(addr)} · {addr.phone}</p><button className="link" onClick={() => setStep(0)}>Change</button></div>
            <div className="review-box"><b>Delivery</b><p>{dOpt.label} · {delivery === "sch" ? slot : `arrives ${eta(dOpt)}`}</p><button className="link" onClick={() => setStep(1)}>Change</button></div>
            <div className="review-box"><b>Pay with</b><p>{payLabel}</p><button className="link" onClick={() => setStep(2)}>Change</button></div>
            {live.on && <Input label="Email for order updates" type="email" autoComplete="email" value={email} readOnly={!!user?.account} onChange={e => { setEmail(e.target.value); setErr(""); }} hint="We'll use it to show this order in your account and to find it if you contact support." />}
            <p className="muted small">By placing this order you agree to our <Link href="/policies/terms" className="link-btn">Terms</Link> and <Link href="/policies/returns" className="link-btn">Return policy</Link>.</p>
            <button className={`btn btn-dark big ${busy ? "loading" : ""}`} onClick={place} disabled={busy}>{busy ? "Placing order…" : method === "cod" ? `Place order · ${inr(pr.pay)}` : `Pay ${inr(pr.pay)}`}</button>
          </div>}
          {err && <p role="alert" style={{ color: "#d42b2b", marginTop: 14 }}>{err}</p>}
          {step < 3 && <button className="btn btn-dark" onClick={next}>Continue to {steps[step + 1].toLowerCase()} <Icon name="arrow" size={16} /></button>}
        </div>
        <aside className="co-summary">
          <h3>Order summary</h3>
          {items.map(x => <div key={x.key} className="cart-row"><img src={x.img} alt="" style={{ filter: x.filter }} /><div style={{ flex: 1 }}><b>{x.name}</b><div className="muted small">Qty {x.qty}{x.size ? ` · ${x.size}` : ""}</div></div><b>{inr(x.price * x.qty)}</b></div>)}
          <CouponBox subtotal={total} code={cValid ? code : ""} setCode={setCode} />
          <div className="sum-rows"><span>Subtotal</span><span>{inr(pr.subtotal)}</span>
            {pr.autoRules?.map(r => <Fragment key={r.name}><span>{r.name}</span><span className="off">−{inr(r.amount)}</span></Fragment>)}
            {pr.discount > 0 && <><span>Coupon ({code})</span><span className="off">−{inr(pr.discount)}</span></>}
            {pr.pointsUsed > 0 && <><span>Bloom points</span><span className="off">−{inr(pr.pointsUsed)}</span></>}
            <span>Delivery</span><span>{pr.ship ? inr(pr.ship) : "Free"}</span>
            {pr.codFee > 0 && <><span>COD fee</span><span>{inr(pr.codFee)}</span></>}
            <b>Total</b><b>{inr(pr.pay)}</b></div>
          <p className="muted small">Includes {inr(pr.tax)} GST{pr.earn > 0 ? ` · You'll earn ${pr.earn} points` : ""}</p>
        </aside>
      </div>
      <Modal open={adding} onClose={() => setAdding(false)} title="Add a new address" wide>
        <AddressForm onCancel={() => setAdding(false)} onSave={a => { Promise.resolve(addrSvc.save(a)).then(x => { setAdding(false); if (x?.id) setAddrId(x.id); }).catch(e => setErr(e.message)); }} />
      </Modal>
    </main>
  );
}
