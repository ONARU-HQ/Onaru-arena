import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { codeExpired } from "./link-core";
import { getUserProfile } from "./public";
import { oauthConfigured, type RobloxIdentity } from "./oauth";

export type LinkState = {
  linked: { robloxUserId: number; username: string; displayName: string } | null;
  pending: { robloxUserId: number; username: string; code: string; expired: boolean } | null;
};

/** Linking writes with the service role (users cannot write this table). Off until the key is configured. */
export const linkingAvailable = () => !!process.env.SUPABASE_SERVICE_ROLE_KEY && oauthConfigured();

export type LinkError = "banned" | "taken" | "roblox_unreachable" | "unavailable";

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

/** Save an identity Roblox itself vouched for through OAuth. Never called with user-typed data. */
export async function saveVerifiedLink(userId: string, who: RobloxIdentity): Promise<{ error?: LinkError }> {
  if (!linkingAvailable()) return { error: "unavailable" };
  const profile = await getUserProfile(who.id);   // public lookup only to refuse banned accounts and get the canonical name
  if (profile?.isBanned) return { error: "banned" };
  const { error } = await createSupabaseAdmin().from("arena_roblox_links").upsert({
    user_id: userId, roblox_user_id: who.id, roblox_username: profile?.name ?? who.username, roblox_display_name: profile?.displayName ?? who.displayName,
    linked_at: new Date().toISOString(),
    pending_roblox_user_id: null, pending_roblox_username: null, pending_code: null, pending_at: null,
  }, { onConflict: "user_id" });
  if (error) return { error: error.code === "23505" ? "taken" : "unavailable" };   // unique(roblox_user_id): already linked to another Arena account
  return {};
}

export async function unlink(userId: string) {
  if (!linkingAvailable()) return;
  await createSupabaseAdmin().from("arena_roblox_links").delete().eq("user_id", userId);
}
