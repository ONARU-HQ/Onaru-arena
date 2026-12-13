"use client";
import { useState } from "react";
import Link from "next/link";
import { createSupabaseBrowser } from "@/lib/supabase/browser";

export function AuthForm({ mode, next, initialError }: { mode: "login" | "signup"; next: string; initialError?: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(initialError === "auth" ? "That sign-in link did not work or has expired. Please try again." : null);
  // No query string on the redirect URL: Supabase's allow-list matches the exact URL, so `next` travels in a short-lived cookie.
  const redirect = () => {
    try { document.cookie = `arena_next=${encodeURIComponent(next)}; path=/; max-age=900; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`; } catch {}
    return `${window.location.origin}/auth/callback`;
  };
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);

  const google = async () => {
    setError(null); setBusy(true);
    const { error } = await createSupabaseBrowser().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirect() } });
    if (error) { setError("Google sign-in is unavailable right now."); setBusy(false); }
  };

  const magic = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setBusy(true);
    const { error } = await createSupabaseBrowser().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirect(), shouldCreateUser: mode === "signup" } });
    setBusy(false);
    if (!error) return setSent(true);
    if (/signups? not allowed|not found/i.test(error.message)) setError("We couldn't find an ONARU account for that email. Create one instead.");
    else if (/rate|seconds/i.test(error.message)) setError("Please wait a moment before requesting another link.");
    else setError("Could not send the link. Check the address and try again.");
  };

  if (sent) return (
    <div className="card pad" role="status" style={{ textAlign: "center", maxWidth: 420, margin: "0 auto" }}>
      <h2>Check your inbox</h2>
      <p className="muted">We sent a secure sign-in link to <b style={{ color: "var(--text)" }}>{email}</b>. Open it on this device to continue.</p>
      <button className="btn" onClick={() => setSent(false)}>Use a different email</button>
    </div>
  );

  return (
    <div className="form">
      <h1 style={{ textAlign: "center" }}>{mode === "login" ? "Sign in" : "Create account"}</h1>
      <p className="muted" style={{ textAlign: "center", margin: 0 }}>One ONARU account across Arena and the rest of ONARU. {mode === "login" ? "New here?" : "Already have one?"} <Link href={`${mode === "login" ? "/signup" : "/login"}?next=${encodeURIComponent(next)}`} style={{ color: "var(--primary)", fontWeight: 700 }}>{mode === "login" ? "Create an account" : "Sign in"}</Link></p>
      <button className="btn block" onClick={google} disabled={busy || !configured}>Continue with Google</button>
      <div className="divider">or use email</div>
      <form onSubmit={magic} className="form" style={{ maxWidth: "none" }}>
        <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></div>
        <button className="btn primary block" disabled={busy || !configured}>{busy ? "Sending…" : "Email me a secure link"}</button>
      </form>
      {error && <p className="err" role="alert">{error}</p>}
      {!configured && <p className="muted" style={{ fontSize: 13 }}>Sign-in isn't configured in this environment yet (Supabase keys missing).</p>}
    </div>
  );
}
