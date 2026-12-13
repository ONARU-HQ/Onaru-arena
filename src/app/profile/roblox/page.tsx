import { redirect } from "next/navigation";
import { getUser } from "@/lib/data";
import { getLinkState, linkingAvailable } from "@/lib/roblox/link";
import { getAvatarHeadshot } from "@/lib/roblox/public";
import { Avatar } from "@/components/ui";
import { cancelAction, startAction, unlinkAction, verifyAction } from "./actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Roblox account" };

const MSG: Record<string, string> = {
  invalid_username: "That doesn't look like a Roblox username (3–20 letters, numbers or one underscore).",
  not_found: "No active Roblox account with that username.",
  banned: "That Roblox account is banned and can't be linked.",
  no_pending: "Start by entering your Roblox username.",
  expired: "That code expired. Start again to get a new one.",
  code_not_found: "We couldn't find the code in your Roblox profile yet. Save it in your About section and try again.",
  taken: "That Roblox account is already linked to another Arena account.",
  roblox_unreachable: "Roblox didn't answer. Try again in a moment.",
  unavailable: "Roblox linking isn't switched on yet.",
  rate: "Too many attempts. Wait a few minutes and try again.",
};

export default async function RobloxLink({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/login?next=/profile/roblox");
  const sp = await searchParams;
  const available = linkingAvailable();
  const { linked, pending } = await getLinkState(user.id);
  const shownId = linked?.robloxUserId ?? pending?.robloxUserId;
  const avatar = shownId ? await getAvatarHeadshot(shownId) : null;

  return (<>
    <h1>Roblox account</h1>
    {sp.ok && <p className="ok" role="status">Roblox account linked.</p>}
    {sp.e && <p className="err" role="alert">{MSG[sp.e] ?? "Something went wrong. Try again."}</p>}

    {!available && <div className="card pad"><p style={{ margin: 0 }}>Roblox linking switches on as soon as the Arena server key is configured. Live player counts already work without it.</p></div>}

    {available && linked && (
      <div className="card pad" style={{ display: "grid", gap: 14 }}>
        <div className="row" style={{ gap: 14 }}>
          <Avatar name={linked.username} url={avatar} size={64} />
          <div><b style={{ fontSize: 18 }}>{linked.displayName}</b><div className="muted">@{linked.username} · verified</div></div>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Your Roblox avatar now shows across Arena. You can remove the code from your Roblox About section.</p>
        <form action={unlinkAction}><button className="btn">Disconnect Roblox</button></form>
      </div>
    )}

    {available && !linked && pending && !pending.expired && (
      <div className="card pad" style={{ display: "grid", gap: 14 }}>
        <div className="row" style={{ gap: 14 }}>
          <Avatar name={pending.username} url={avatar} size={56} />
          <div><b>@{pending.username}</b><div className="muted" style={{ fontSize: 13 }}>Is this you? If not, cancel and re-enter your username.</div></div>
        </div>
        <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8 }}>
          <li>Copy this code: <code className="code">{pending.code}</code></li>
          <li>On Roblox, open your profile, tap <b>Edit</b>, paste the code anywhere in <b>About</b>, and save.</li>
          <li>Come back here and tap <b>Verify</b>. The code expires in 30 minutes.</li>
        </ol>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <form action={verifyAction}><button className="btn primary">Verify</button></form>
          <form action={cancelAction}><button className="btn">Cancel</button></form>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>This proves the account is yours — only you can edit your own Roblox profile.</p>
      </div>
    )}

    {available && !linked && (!pending || pending.expired) && (
      <form action={startAction} className="form card pad" style={{ width: "100%", maxWidth: 520, margin: 0 }}>
        <div className="field">
          <label htmlFor="ru">Your Roblox username</label>
          <input id="ru" name="username" className="input" placeholder="e.g. TheSavrynCity" minLength={3} maxLength={20} autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          <span className="muted" style={{ fontSize: 13 }}>We'll ask you to paste a one-time code into your Roblox profile to prove it's yours. No Roblox password is ever needed.</span>
        </div>
        <button className="btn primary">Continue</button>
      </form>
    )}
  </>);
}
