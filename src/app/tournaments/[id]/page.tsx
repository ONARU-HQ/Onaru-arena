import { notFound } from "next/navigation";
import { getTournament } from "@/lib/data";
import { fmtDate } from "@/components/ui";
export const dynamic = "force-dynamic";
export default async function Tournament({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTournament((await params).id);
  if (!t) notFound();
  return (<><span className={`badge ${t.status === "LIVE" ? "live" : t.status === "COMPLETED" ? "ended" : "soon"}`} style={{ justifySelf: "start" }}>{t.status}</span><h1>{t.name}</h1>
    <p className="muted" style={{ margin: 0 }}>{fmtDate(t.starts_at)} → {fmtDate(t.ends_at)} (WAT)</p>{t.description && <p>{t.description}</p>}</>);
}
