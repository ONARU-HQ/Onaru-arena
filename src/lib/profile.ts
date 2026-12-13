import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";

/** Public alias only — never derived from the email address. */
export function deriveDisplayName(user: Pick<User, "user_metadata" | "id">): string {
  const full = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "");
  const first = full.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, 24) ?? "";
  if (first.length >= 2) return first;
  return `Spectator${(parseInt(user.id.replace(/-/g, "").slice(0, 6), 16) % 9000) + 1000}`;
}

export async function ensureArenaProfile(sb: SupabaseClient, user: User) {
  await sb.from("arena_profiles").upsert(
    { user_id: user.id, display_name: deriveDisplayName(user), avatar_url: user.user_metadata?.avatar_url ?? null },
    { onConflict: "user_id", ignoreDuplicates: true },
  );
}
