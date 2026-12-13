export const appUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
export const hasSupabase = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
/** Demo fixtures are for design review only and can never run in production. */
export const isDemo = () =>
  process.env.ARENA_DEMO_MODE === "true" && process.env.VERCEL_ENV !== "production";
export const wageringEnabled = () => false; // out of scope by PRD — hard-wired off
