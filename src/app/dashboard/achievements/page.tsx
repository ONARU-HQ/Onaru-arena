import { getDashboard } from "@/lib/data";
import { Pills } from "@/components/ui";
import { DASH_TABS } from "../page";
export const dynamic = "force-dynamic";
export const metadata = { title: "Achievements" };
export default async function Achievements() {
  const d = await getDashboard();
  return (<><h1>Achievements</h1><Pills current="/dashboard/achievements" items={DASH_TABS} />
    <div className="grid-2">{d?.achievements.map((a) => (
      <div key={a.id} className="card pad" style={{ opacity: a.unlocked_at ? 1 : 0.55, borderColor: a.unlocked_at ? "var(--primary)" : undefined }}>
        <div className="row between"><h3>{a.name}</h3><span className={`badge ${a.unlocked_at ? "soon" : "ended"}`}>{a.unlocked_at ? "Unlocked" : "Locked"}</span></div>
        <p className="muted" style={{ marginBottom: 0 }}>{a.description}</p></div>))}</div></>);
}
