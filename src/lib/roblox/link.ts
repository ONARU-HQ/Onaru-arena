import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { codeExpired, descriptionHasCode, newLinkCode } from "./link-core";
import { findUserByUsername, getUserProfile, isValidRobloxUsername } from "./public";

export type LinkState = {
  linked: { robloxUserId: number; username: string; displayName: string } | null;
  pending: { robloxUserId: number; username: string; code: string; expired: boolean } | null;
};

/** Linking writes with the service role (users cannot write this table). Off until the key is configured. */
export const linkingAvailable = () => !!process.env.SUPABASE_SERVICE_ROLE_KEY;

export type LinkError = "invalid_username" | "not_found" | "banned" | "no_pending" | "expired" | "code_not_found" | "taken" | "roblox_unreachable" | "unavailable";

export async function getLinkState(userId: string): Promise<LinkState> {
  if (!linkingAvailable()) return { linked: null, pending: null };
  const { data } = await createSupabaseAdmin().from("arena_roblox_links").select("*").eq("user_id", userId).maybeSingle();
  if (!data) return { linked: null, pending: null };
  return {
    linked: data.roblox_user_id ? { robloxUserId: Number(data.roblox_user_id), username: data.roblox_username, displayName: data.roblox_display_name ?? data.roblox_username } : null,
    pending: data.pending_roblox_user_id && data.pending_code
      ? { robloxUserId: Number(data.pending_roblox_user_id), username: data.pending_roblox_username, code: data.pending_code, expired: codeExpired(data.pending_at) }
      : null,
  };
}

export async function startLink(userId: string, username: string): Promise<{ error?: LinkError }> {
  if (!linkingAvailable()) return { error: "unavailable" };
  const name = username.trim();
  if (!isValidRobloxUsername(name)) return { error: "invalid_username" };
  const u = await findUserByUsername(name);
  if (!u) return { error: "not_found" };
  const { error } = await createSupabaseAdmin().from("arena_roblox_links").upsert(
    { user_id: userId, pending_roblox_user_id: u.id, pending_roblox_username: u.name, pending_code: newLinkCode(), pending_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  return error ? { error: "unavailable" } : {};
}

export async function verifyLink(userId: string): Promise<{ error?: LinkError }> {
  if (!linkingAvailable()) return { error: "unavailable" };
  const db = createSupabaseAdmin();
  const { pending } = await getLinkState(userId);
  if (!pending) return { error: "no_pending" };
  if (pending.expired) return { error: "expired" };
  const profile = await getUserProfile(pending.robloxUserId);
  if (!profile) return { error: "roblox_unreachable" };
  if (profile.isBanned) return { error: "banned" };
  if (!descriptionHasCode(profile.description, pending.code)) return { error: "code_not_found" };
  const { error } = await db.from("arena_roblox_links").update({
    roblox_user_id: profile.id, roblox_username: profile.name, roblox_display_name: profile.displayName, linked_at: new Date().toISOString(),
    pending_roblox_user_id: null, pending_roblox_username: null, pending_code: null, pending_at: null,
  }).eq("user_id", userId);
  if (error) return { error: error.code === "23505" ? "taken" : "unavailable" };   // unique(roblox_user_id): already linked to another Arena account
  return {};
}

export async function cancelPending(userId: string) {
  if (!linkingAvailable()) return;
  await createSupabaseAdmin().from("arena_roblox_links").update({ pending_roblox_user_id: null, pending_roblox_username: null, pending_code: null, pending_at: null }).eq("user_id", userId);
}

export async function unlink(userId: string) {
  if (!linkingAvailable()) return;
  await createSupabaseAdmin().from("arena_roblox_links").delete().eq("user_id", userId);
}
