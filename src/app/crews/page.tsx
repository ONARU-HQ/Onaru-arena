import Link from "next/link";
import { IconChevron } from "@/components/icons";
import { getCrews } from "@/lib/data";
import { CrewCrest } from "@/components/CrewCrest";
import { Empty } from "@/components/ui";
export const dynamic = "force-dynamic";
export const metadata = { title: "Crews" };
export default async function Crews() {
  const crews = await getCrews();
  return (<><h1>Crews</h1>
    {crews.length ? <div className="card list">{crews.map((c) => (
      <Link key={c.id} href={`/crews/${c.id}`}><CrewCrest crew={c} small /><div><b>{c.name}</b><div className="muted" style={{ fontSize: 13 }}>{c.matches_played} matches · {c.wins} wins</div></div><IconChevron className="chev" /></Link>))}</div>
      : <Empty title="No crews yet">Crews appear automatically after their first match.</Empty>}</>);
}
