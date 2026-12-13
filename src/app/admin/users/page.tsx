import { createSupabaseServer } from "@/lib/supabase/server";
export default async function AdminUsers() {
  const sb = await createSupabaseServer();
  const { data } = await sb.from("user_roles").select("user_id, role");
  const ids = (data ?? []).map((r: any) => r.user_id);
  const { data: names } = ids.length ? await sb.from("arena_profiles").select("user_id, display_name").in("user_id", ids) : { data: [] };
  const nm = new Map((names ?? []).map((n: any) => [n.user_id, n.display_name]));
  return (<><p className="muted" style={{ margin: 0 }}>Roles are managed centrally in ONARU OS. Arena reads them; it does not create a separate permission system. Email addresses are never shown here.</p>
    <div className="card tablewrap"><table className="t"><thead><tr><th>Account</th><th>Role</th></tr></thead><tbody>
      {(data ?? []).map((r: any, i: number) => <tr key={i}><td>{nm.get(r.user_id) ?? `${String(r.user_id).slice(0, 8)}… (no Arena profile)`}</td><td>{r.role}</td></tr>)}
      {!data?.length && <tr><td colSpan={2} className="muted">No role records visible.</td></tr>}</tbody></table></div></>);
}
