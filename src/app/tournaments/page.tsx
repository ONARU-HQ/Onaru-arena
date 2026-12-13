import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { getTournaments } from "@/lib/data";
import { Empty, fmtDate } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Tournaments" };
export default async function Tournaments() {
  const list = await getTournaments();
  return (<><h1>Tournaments</h1>{list.length ? <div className="card list">{list.map((t) => (
    <Link key={t.id} href={`/tournaments/${t.id}`}><span className={`badge ${t.status === "LIVE" ? "live" : t.status === "COMPLETED" ? "ended" : "soon"}`}>{t.status}</span><div><b>{t.name}</b><div className="muted" style={{ fontSize: 13 }}>{fmtDate(t.starts_at)}</div></div><IconChevron className="chev" /></Link>))}</div>
    : <Empty title="No tournaments scheduled">Competition schedules will be announced here.</Empty>}</>);
}
