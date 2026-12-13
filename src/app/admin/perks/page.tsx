import { createSupabaseServer } from "@/lib/supabase/server";
import { savePerk, togglePerk } from "../actions";
export default async function AdminPerks() {
  const sb = await createSupabaseServer();
  const [perks, sold] = await Promise.all([
    sb.from("arena_perks").select("id, name, description, price_tokens, enabled").order("created_at", { ascending: false }),
    sb.from("arena_token_ledger").select("perk_id").eq("kind", "PERK_SPEND"),
  ]);
  const count = new Map<string, number>();
  (sold.data ?? []).forEach((r: any) => count.set(r.perk_id, (count.get(r.perk_id) ?? 0) + 1));
  return (<>
    <form action={savePerk} className="card pad form" style={{ maxWidth: "none", margin: 0 }}>
      <h3>New perk</h3>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>New perks start switched off. Buying a perk deducts tokens and records it; delivering the perk itself (a badge, a banner, an entry) is handled by you or the game for now.</p>
      <div className="field"><label htmlFor="pn">Name</label><input id="pn" className="input" name="name" maxLength={60} required /></div>
      <div className="field"><label htmlFor="pd">Description</label><input id="pd" className="input" name="description" maxLength={200} /></div>
      <div className="field"><label htmlFor="pp">Price (ONARU tokens)</label><input id="pp" className="input" name="price_tokens" inputMode="decimal" required /></div>
      <button className="btn primary">Create perk</button>
    </form>
    <div className="card list">
      {(perks.data ?? []).map((p: any) => (
        <div key={p.id} style={{ display: "grid", gap: 10 }}>
          <form action={savePerk} className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <input type="hidden" name="id" value={p.id} />
            <input className="input" style={{ flex: "2 1 160px" }} name="name" defaultValue={p.name} maxLength={60} />
            <input className="input" style={{ flex: "1 1 100px" }} name="price_tokens" defaultValue={Number(p.price_tokens)} inputMode="decimal" />
            <input className="input" style={{ flex: "3 1 200px" }} name="description" defaultValue={p.description ?? ""} maxLength={200} />
            <button className="btn" style={{ minHeight: 40 }}>Save</button>
          </form>
          <form action={togglePerk} className="row between">
            <span className="muted" style={{ fontSize: 13 }}>{count.get(p.id) ?? 0} bought</span>
            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="enabled" value={String(!p.enabled)} />
            <button className={`btn${p.enabled ? " primary" : ""}`} style={{ minHeight: 40 }}>{p.enabled ? "On — tap to switch off" : "Off — tap to switch on"}</button>
          </form>
        </div>))}
      {!perks.data?.length && <div className="muted">No perks yet.</div>}
    </div></>);
}
