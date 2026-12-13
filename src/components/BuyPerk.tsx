"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function BuyPerk({ id, price, balance }: { id: string; price: number; balance: number }) {
  const r = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const short = balance < price;
  async function buy() {
    if (!window.confirm("Spend tokens on this perk? This can't be undone.")) return;
    setBusy(true); setMsg(null);
    const res = await fetch("/api/tokens/spend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perk_id: id }) });
    setBusy(false);
    if (res.ok) { r.refresh(); return; }
    const j = await res.json().catch(() => ({}));
    setMsg(j.error === "insufficient_balance" ? "Not enough tokens" : "Unavailable");
  }
  return <span style={{ display: "grid", justifyItems: "end", gap: 4 }}><button className="btn primary" style={{ minHeight: 38 }} disabled={busy || short} onClick={buy}>{busy ? "…" : short ? "Need more" : "Buy"}</button>{msg && <span className="err" style={{ fontSize: 12 }}>{msg}</span>}</span>;
}
