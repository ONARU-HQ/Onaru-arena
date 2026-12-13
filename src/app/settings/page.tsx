import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { getUser } from "@/lib/data";
export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

async function save(formData: FormData) {
  "use server";
  const user = await getUser();
  if (!user) redirect("/login?next=/settings");
  const name = String(formData.get("display_name") ?? "").trim();
  if (!/^[\p{L}\p{N}_. -]{2,24}$/u.test(name)) redirect("/settings?error=name");
  const sb = await createSupabaseServer();
  await sb.from("arena_profiles").update({ display_name: name, notifications_enabled: formData.get("notifications") === "on" }).eq("user_id", user.id);
  revalidatePath("/", "layout");
  redirect("/settings?saved=1");
}

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const sp = await searchParams;
  const user = await getUser();
  const sb = await createSupabaseServer();
  const { data } = await sb.from("arena_profiles").select("display_name, notifications_enabled").eq("user_id", user!.id).maybeSingle();
  return (<><h1>Settings</h1>
    <form action={save} className="form card pad" style={{ width: "100%", maxWidth: 520, margin: 0 }}>
      <div className="field"><label htmlFor="dn">Public display name</label><input id="dn" name="display_name" className="input" defaultValue={data?.display_name ?? ""} minLength={2} maxLength={24} required /><span className="muted" style={{ fontSize: 13 }}>Shown on leaderboards. Never your email or real name unless you choose it.</span></div>
      <label className="tgl"><input type="checkbox" name="notifications" defaultChecked={data?.notifications_enabled ?? true} /> Match and prediction notifications</label>
      {sp.error && <p className="err" role="alert">Use 2–24 letters, numbers, spaces, dots, dashes or underscores.</p>}
      {sp.saved && <p className="ok" role="status">Saved.</p>}
      <button className="btn primary">Save changes</button>
    </form>
    <form action="/auth/signout" method="post"><button className="btn">Sign out</button></form></>);
}
