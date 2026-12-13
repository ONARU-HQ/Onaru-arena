import { createSupabaseServer } from "@/lib/supabase/server";
import { getFlags, getUser } from "@/lib/data";
import { BuyTokens } from "@/components/BuyTokens";
import { Empty } from "@/components/ui";
import { BuyPerk } from "@/components/BuyPerk";
export const dynamic = "force-dynamic";
export const metadata = { title: "Wallet" };
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 4 });
const label: Record<string, string> = { PURCHASE: "Purchase", PERK_SPEND: "Perk", REFUND: "Refund", ADJUSTMENT: "Adjustment" };

export default async function Wallet() {
  const user = await getUser();
  const sb = await createSupabaseServer();
  const [flags, settings, w, ledger, att, perks] = await Promise.all([
    getFlags(),
    sb.from("arena_token_settings").select("tokens_per_ngn, min_ngn, max_ngn").eq("id", 1).maybeSingle(),
    sb.from("arena_token_wallets").select("balance").eq("user_id", user!.id).maybeSingle(),
    sb.from("arena_token_ledger").select("id, kind, amount, note, created_at").order("id", { ascending: false }).limit(30),
    sb.from("arena_age_attestations").select("verified_at").eq("user_id", user!.id).maybeSingle(),
    sb.from("arena_perks").select("id, name, description, price_tokens").order("price_tokens"),
  ]);
  const s = settings.data;
  const open = !!flags.token_purchases && !!s?.tokens_per_ngn;
  return (<>
    <div><span className="eyebrow">ONARU Arena</span><h1>Wallet</h1></div>
    <div className="card kpi" style={{ padding: 20 }}><div className="v">{fmt(Number(w.data?.balance ?? 0))}</div><div className="l">ONARU token balance</div></div>
    <BuyTokens tokensPerNgn={Number(s?.tokens_per_ngn ?? 0)} min={s?.min_ngn ?? 1000} max={s?.max_ngn ?? 50000} attested={!!att.data} verified={!!att.data?.verified_at}
      requireVerified={process.env.ARENA_REQUIRE_ID_VERIFICATION !== "false"} open={open} />
    <h2 style={{ fontSize: 20 }}>Perks</h2>
    {perks.data?.length ? <div className="card list">{perks.data.map((p: any) => <div key={p.id}><span className="rank">★</span><div><b>{p.name}</b>{p.description && <div className="muted" style={{ fontSize: 13 }}>{p.description}</div>}</div><span style={{ display: "grid", justifyItems: "end", gap: 6 }}><b>{fmt(Number(p.price_tokens))}</b><BuyPerk id={p.id} price={Number(p.price_tokens)} balance={Number(w.data?.balance ?? 0)} /></span></div>)}</div> : <Empty title="No perks available yet" />}
    <h2 style={{ fontSize: 20 }}>History</h2>
    {ledger.data?.length ? <div className="card list">{ledger.data.map((l: any) => <div key={l.id}><span className="rank" style={{ color: Number(l.amount) > 0 ? "var(--ok)" : "var(--muted)" }}>{Number(l.amount) > 0 ? "+" : "−"}</span><div><b>{l.note ?? label[l.kind]}</b><div className="muted" style={{ fontSize: 13 }}>{new Date(l.created_at).toLocaleDateString("en-GB")}</div></div><b>{fmt(Math.abs(Number(l.amount)))}</b></div>)}</div> : <Empty title="No transactions yet" />}
  </>);
}
