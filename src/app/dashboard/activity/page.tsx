import { getDashboard, getMyPredictions, getNotifications } from "@/lib/data";
import { Empty, Pills } from "@/components/ui";
import { DASH_TABS } from "../page";
export const dynamic = "force-dynamic";
export const metadata = { title: "Activity" };
export default async function Activity() {
  const [d, preds, notes] = await Promise.all([getDashboard(), getMyPredictions(50), getNotifications(50)]);
  const items = [
    ...preds.map((p) => ({ at: p.created_at, text: `Predicted ${p.choice}${p.match_title ? ` — ${p.match_title}` : ""}` })),
    ...notes.map((n) => ({ at: n.created_at, text: n.title })),
    ...(d?.achievements.filter((a) => a.unlocked_at).map((a) => ({ at: a.unlocked_at!, text: `Unlocked ${a.name}` })) ?? []),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 60);
  return (<><h1>Activity</h1><Pills current="/dashboard/activity" items={DASH_TABS} />
    {items.length ? <div className="tl"><ul>{items.map((i, n) => <li key={n} style={{ gridTemplateColumns: "90px 1fr" }}><time>{new Date(i.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</time><span>{i.text}</span></li>)}</ul></div> : <Empty title="Nothing yet">Your predictions and achievements will show up here.</Empty>}</>);
}
