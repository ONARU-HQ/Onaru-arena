# Authentication

Arena uses the **shared ONARU OS identity** (Supabase Auth, project `ltwrbgndncispmigvvga`). It never creates a second account system.

## Flows
- Google OAuth and email magic link (`/login`, `/signup`).
- `/login` uses `shouldCreateUser: false` so a typo cannot silently create an account; `/signup` creates one.
- Callback: `/auth/callback` exchanges the code, ensures an `arena_profiles` row, then redirects to `next`.
- `next` passes through `safeNext()` — same-origin paths only, so redirects cannot be used for open-redirect phishing.
- Middleware sends signed-out users from `/predict`, `/dashboard`, `/notifications`, `/profile`, `/settings`, `/admin` to `/login?next=…`.
- Admin pages call `is_admin()` (ONARU OS). Unauthorised users get a 404, not a 403. Every admin server action re-checks the role.

## Supabase dashboard — required before go-live (needs Yomi)
1. **Authentication → URL Configuration → Redirect URLs**: add
   `https://arena.onaru.app/auth/callback` and (for previews) `https://*-onaru.vercel.app/auth/callback`.
   Do not remove existing ONARU OS entries.
2. **Google provider**: already used by ONARU OS; add `arena.onaru.app` to the Google OAuth client's authorised origins if Google rejects it.
3. **Site URL** stays as ONARU OS's. Arena passes `redirectTo` explicitly.

## Cross-subdomain sessions (optional, not assumed)
Set `ARENA_COOKIE_DOMAIN=.onaru.app` only after confirming ONARU OS and Arena share a parent domain and you want one sign-in across both. Leave empty for isolated sessions (the default). Test sign-out on both apps before enabling.

## Account linking
If a person signs in with Google and later uses a magic link on the same email, Supabase links them only when the email is verified. Do not enable manual linking for unverified emails.

## Privacy
Arena never reads `public.profiles` (it holds email addresses). Public surfaces show `arena_profiles.display_name` only — first name or `SpectatorNNNN`. Users can change it in Settings.
