import { createSupabaseServer } from "@/lib/supabase/server";
import { saveTokenSettings } from "../actions";
export default async function AdminTokens() {
  const sb = await createSupabaseServer();
  const [s, orders, supply] = await Promise.all([
    sb.from("arena_token_settings").select("*").eq("id", 1).maybeSingle(),
    sb.from("arena_token_orders").select("id, status, ngn_kobo, tokens, created_at, provider_ref").order("created_at", { ascending: false }).limit(50),
    sb.from("arena_token_wallets").select("balance"),
  ]);
  const held = (supply.data ?? []).reduce((a: number, w: any) => a + Number(w.balance), 0);
  const paid = (orders.data ?? []).filter((o: any) => o.status === "PAID").reduce((a: number, o: any) => a + o.ngn_kobo / 100, 0);
  return (<>
    <div className="kpis"><div className="card kpi"><div className="v">{held.toLocaleString()}</div><div className="l">Tokens held by users</div></div><div className="card kpi"><div className="v">₦{paid.toLocaleString()}</div><div className="l">Paid (last 50 orders)</div></div></div>
    <form action={saveTokenSettings} className="card pad form" style={{ maxWidth: "none", margin: 0 }}>
      <h3>Rate and limits</h3>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Leave the rate empty to close purchases. Each order locks the rate it was created at.</p>
      <div className="field"><label htmlFor="r">ONARU tokens per ₦1</label><input id="r" className="input" name="tokens_per_ngn" inputMode="decimal" defaultValue={s.data?.tokens_per_ngn ?? ""} /></div>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <div className="field"><label>Min ₦</label><input className="input" name="min_ngn" defaultValue={s.data?.min_ngn} inputMode="numeric" /></div>
        <div className="field"><label>Max ₦ per order</label><input className="input" name="max_ngn" defaultValue={s.data?.max_ngn} inputMode="numeric" /></div>
        <div className="field"><label>Daily ₦ per user</label><input className="input" name="daily_limit_ngn" defaultValue={s.data?.daily_limit_ngn} inputMode="numeric" /></div></div>
      <button className="btn primary">Save</button></form>
    <div className="card tablewrap"><table className="t"><thead><tr><th>Order</th><th>Status</th><th>₦</th><th>Tokens</th><th>Ref</th></tr></thead><tbody>
      {(orders.data ?? []).map((o: any) => <tr key={o.id}><td><code>{o.id.slice(0, 8)}</code></td><td>{o.status}</td><td>{(o.ngn_kobo / 100).toLocaleString()}</td><td>{Number(o.tokens).toLocaleString()}</td><td className="muted">{o.provider_ref?.slice(0, 14) ?? "—"}</td></tr>)}
      {!orders.data?.length && <tr><td colSpan={5} className="muted">No orders yet.</td></tr>}</tbody></table></div></>);
}
