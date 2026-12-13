"use server";
import { revalidatePath } from "next/cache";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getUser, isAdmin } from "@/lib/data";
import { publishCommand } from "@/lib/roblox/openCloud";

async function guard() {
  const user = await getUser();
  if (!user || !(await isAdmin())) throw new Error("forbidden");   // re-checked on every action, not just in the layout
  return user;
}
const audit = (actor: string, action: string, target: string | null, meta: object = {}) =>
  createSupabaseAdmin().from("arena_audit_logs").insert({ actor_id: actor, action, target, meta });

export async function toggleFlag(formData: FormData) {
  const u = await guard();
  const key = String(formData.get("key")); const enabled = formData.get("enabled") === "true";
  if (key === "wagering") return;                      // wagering is out of scope and cannot be enabled
  await createSupabaseAdmin().from("arena_feature_flags").update({ enabled, updated_by: u.id, updated_at: new Date().toISOString() }).eq("key", key);
  await audit(u.id, "FLAG_TOGGLED", key, { enabled });
  revalidatePath("/admin");
}

export async function cancelMatch(formData: FormData) {
  const u = await guard();
  const id = String(formData.get("match_id"));
  await createSupabaseAdmin().rpc("arena_cancel_match", { p_match: id, p_admin: u.id });
  revalidatePath("/admin/matches");
}

export async function setGameConfig(formData: FormData) {
  const u = await guard();
  const id = String(formData.get("game_id"));
  const num = (k: string) => { const v = String(formData.get(k) ?? "").trim(); return /^\d{1,15}$/.test(v) ? Number(v) : null; };
  await createSupabaseAdmin().from("arena_games").update({ roblox_universe_id: num("universe_id"), roblox_place_id: num("place_id") }).eq("id", id);
  await audit(u.id, "GAME_CONFIG_UPDATED", id);
  revalidatePath("/admin");
}

export async function publishAnnouncement(formData: FormData) {
  const u = await guard();
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  if (!title) return;
  await createSupabaseAdmin().from("arena_notifications").insert({ user_id: null, kind: "ANNOUNCEMENT", title, body: String(formData.get("body") ?? "").slice(0, 400) || null });
  await audit(u.id, "ANNOUNCEMENT_PUBLISHED", title);
  revalidatePath("/notifications");
}

export async function requestSnapshot(formData: FormData) {
  const u = await guard();
  const db = createSupabaseAdmin();
  const { data: m } = await db.from("arena_matches").select("external_match_id, game:arena_games(roblox_universe_id)").eq("id", String(formData.get("match_id"))).maybeSingle();
  const uni = (m as any)?.game?.roblox_universe_id;
  if (!m || !uni) return;
  await publishCommand(uni, { cmd: "REQUEST_SNAPSHOT", matchId: m.external_match_id });
  await audit(u.id, "SNAPSHOT_REQUESTED", m.external_match_id);
}

export async function saveTokenSettings(formData: FormData) {
  const u = await guard();
  const rateRaw = String(formData.get("tokens_per_ngn") ?? "").trim();
  const rate = rateRaw === "" ? null : Number(rateRaw);
  if (rate !== null && (!Number.isFinite(rate) || rate <= 0)) return;
  const int = (k: string, d: number) => { const v = Number(formData.get(k)); return Number.isInteger(v) && v > 0 ? v : d; };
  const min = int("min_ngn", 1000), max = Math.max(min, int("max_ngn", 50000)), daily = Math.max(max, int("daily_limit_ngn", 100000));
  await createSupabaseAdmin().from("arena_token_settings").update({ tokens_per_ngn: rate, min_ngn: min, max_ngn: max, daily_limit_ngn: daily, updated_by: u.id, updated_at: new Date().toISOString() }).eq("id", 1);
  await audit(u.id, "TOKEN_SETTINGS_UPDATED", "arena_token_settings", { tokens_per_ngn: rate, min, max, daily });
  revalidatePath("/admin/tokens"); revalidatePath("/wallet");
}

export async function savePerk(formData: FormData) {
  const u = await guard();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const description = String(formData.get("description") ?? "").trim().slice(0, 200) || null;
  const price = Number(formData.get("price_tokens"));
  if (!name || !Number.isFinite(price) || price <= 0 || price > 1_000_000_000) return;
  const db = createSupabaseAdmin();
  if (/^[0-9a-f-]{36}$/.test(id)) {
    await db.from("arena_perks").update({ name, description, price_tokens: price }).eq("id", id);
    await audit(u.id, "PERK_UPDATED", id, { name, price });
  } else {
    const { data } = await db.from("arena_perks").insert({ name, description, price_tokens: price, enabled: false }).select("id").single();
    await audit(u.id, "PERK_CREATED", data?.id ?? null, { name, price });
  }
  revalidatePath("/admin/perks"); revalidatePath("/wallet");
}

export async function togglePerk(formData: FormData) {
  const u = await guard();
  const id = String(formData.get("id") ?? ""); const enabled = formData.get("enabled") === "true";
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  await createSupabaseAdmin().from("arena_perks").update({ enabled }).eq("id", id);
  await audit(u.id, enabled ? "PERK_ENABLED" : "PERK_DISABLED", id);
  revalidatePath("/admin/perks"); revalidatePath("/wallet");
}
