import { createSupabaseServer } from "@/lib/supabase/server";
export default async function AdminAudit() {
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_audit_logs").select("id, action, target, actor_id, created_at").order("id", { ascending: false }).limit(100);
  return (<div className="card tablewrap"><table className="t"><thead><tr><th>When</th><th>Action</th><th>Target</th><th>Actor</th></tr></thead><tbody>
    {(data ?? []).map((a: any) => <tr key={a.id}><td className="muted">{new Date(a.created_at).toLocaleString("en-GB", { timeZone: "Africa/Lagos" })}</td><td>{a.action}</td><td>{a.target ?? "—"}</td><td className="muted">{a.actor_id ? String(a.actor_id).slice(0, 8) + "…" : "system"}</td></tr>)}
    {!data?.length && <tr><td colSpan={4} className="muted">No administrative actions recorded yet.</td></tr>}</tbody></table></div>);
}
