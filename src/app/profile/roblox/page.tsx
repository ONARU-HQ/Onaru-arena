import { redirect } from "next/navigation";
import { getUser } from "@/lib/data";
import { getLinkState, linkingAvailable } from "@/lib/roblox/link";
import { getAvatarHeadshot } from "@/lib/roblox/public";
import { Avatar } from "@/components/ui";
import { unlinkAction } from "./actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "Roblox account" };

const MSG: Record<string, string> = {
  denied: "Roblox sign-in was cancelled. Nothing was linked.",
  state: "That sign-in expired or didn't match. Tap the button to try again.",
  banned: "That Roblox account is banned and can't be linked.",
  taken: "That Roblox account is already linked to another Arena account.",
  roblox_unreachable: "Roblox didn't confirm the sign-in. Try again in a moment.",
  unavailable: "Roblox linking isn't switched on yet.",
  rate: "Too many attempts. Wait a few minutes and try again.",
};

export default async function RobloxLink({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/login?next=/profile/roblox");
  const sp = await searchParams;
  const available = linkingAvailable();
  const { linked } = await getLinkState(user.id);
  const avatar = linked ? await getAvatarHeadshot(linked.robloxUserId) : null;

  return (<>
    <h1>Roblox account</h1>
    {sp.ok && <p className="ok" role="status">Roblox account linked.</p>}
    {sp.e && <p className="err" role="alert">{MSG[sp.e] ?? "Something went wrong. Try again."}</p>}

    {!available && <div className="card pad"><p style={{ margin: 0 }}>Roblox sign-in switches on as soon as the Roblox app keys are added to Arena. Live player counts already work without it.</p></div>}

    {available && linked && (
      <div className="card pad" style={{ display: "grid", gap: 14 }}>
        <div className="row" style={{ gap: 14 }}>
          <Avatar name={linked.username} url={avatar} size={64} />
          <div><b style={{ fontSize: 18 }}>{linked.displayName}</b><div className="muted">@{linked.username} · verified</div></div>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Your Roblox avatar now shows across Arena.</p>
        <form action={unlinkAction}><button className="btn">Disconnect Roblox</button></form>
      </div>
    )}

    {available && !linked && (
      <div className="card pad" style={{ display: "grid", gap: 14 }}>
        <p style={{ margin: 0 }}>Sign in with Roblox to prove this account is yours. You approve on Roblox's own page; Arena never sees your password.</p>
        <a className="btn primary" href="/auth/roblox/start">Sign in with Roblox</a>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>Arena only receives your Roblox username and ID.</p>
      </div>
    )}
  </>);
}
