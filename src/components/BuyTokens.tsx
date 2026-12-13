"use client";
import { useState } from "react";

type Props = { tokensPerNgn: number; min: number; max: number; attested: boolean; verified: boolean; open: boolean; requireVerified: boolean };
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 4 });

export function BuyTokens({ tokensPerNgn, min, max, attested: a0, verified, open, requireVerified }: Props) {
  const [amount, setAmount] = useState(min);
  const [attested, setAttested] = useState(a0);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const msg: Record<string, string> = {
    purchases_closed: "Token purchases are not open yet.", daily_limit_reached: "You've reached today's purchase limit.",
    amount_out_of_range: `Choose between ₦${min.toLocaleString()} and ₦${max.toLocaleString()}.`, identity_verification_required: "Identity verification is required before you can buy.",
    payment_provider_unavailable: "Payments are unavailable right now. You have not been charged.", slow_down: "Please wait a moment and try again.",
  };
  if (!open) return <p className="muted">Token purchases are not open yet.</p>;

  async function attest() {
    setBusy(true); setErr(null);
    const r = await fetch("/api/tokens/attest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ over18: true }) });
    setBusy(false);
    if (r.ok) setAttested(true); else setErr("Could not save. Try again.");
  }
  async function pay() {
    setBusy(true); setErr(null);
    const r = await fetch("/api/tokens/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount_ngn: amount }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.checkout_url) { window.location.href = j.checkout_url; return; }
    setBusy(false); setErr(msg[j.error] ?? "Something went wrong. You have not been charged.");
  }

  if (!attested) return (
    <div className="card pad form" style={{ margin: 0, maxWidth: "none" }}>
      <h3>Before you buy</h3>
      <p className="muted" style={{ margin: 0 }}>Token purchases are for adults only. Players under 18 can still watch, follow and make free predictions.</p>
      <label className="tgl"><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /> I confirm I am 18 or older</label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn primary" disabled={!confirm || busy} onClick={attest}>Continue</button>
    </div>);

  if (requireVerified && !verified) return (
    <div className="card pad"><h3>Identity check needed</h3><p className="muted" style={{ marginBottom: 0 }}>We verify buyers through TRYSA before the first purchase. Once your check is complete this page unlocks automatically.</p></div>);

  const valid = Number.isInteger(amount) && amount >= min && amount <= max;
  return (
    <div className="card pad form" style={{ margin: 0, maxWidth: "none" }}>
      <h3>Buy ONARU tokens</h3>
      <div className="field"><label htmlFor="amt">Amount in Naira (₦)</label>
        <input id="amt" className="input" inputMode="numeric" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, "")))} /></div>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>{[1000, 2000, 5000, 10000].filter((n) => n >= min && n <= max).map((n) => <button key={n} type="button" className="pill" onClick={() => setAmount(n)}>₦{n.toLocaleString()}</button>)}</div>
      <p style={{ margin: 0 }}>You receive <b style={{ color: "var(--primary)" }}>{valid ? fmt(amount * tokensPerNgn) : "—"} ONARU</b></p>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Tokens are an in-app balance for perks. They can't be used to stake on predictions and can't be withdrawn or sold. Paid securely through TRYSA.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn primary block" disabled={!valid || busy} onClick={pay}>{busy ? "Opening checkout…" : "Pay with Paystack"}</button>
    </div>);
}
