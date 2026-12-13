import Link from "next/link";
import { getNotifications } from "@/lib/data";
import { Empty } from "@/components/ui";
import { MarkRead } from "@/components/MarkRead";
export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };
export default async function Notifications() {
  const list = await getNotifications();
  const unread = list.some((n) => !n.read_at && n.kind !== "ANNOUNCEMENT");
  return (<><div className="row between"><h1>Notifications</h1>{unread && <MarkRead />}</div>
    {list.length ? <div className="card list">{list.map((n) => { const body = (<><span className="rank" style={{ color: n.read_at ? "var(--muted)" : "var(--primary)" }}>●</span><div><b>{n.title}</b>{n.body && <div className="muted" style={{ fontSize: 13 }}>{n.body}</div>}</div><span className="muted" style={{ fontSize: 12 }}>{new Date(n.created_at).toLocaleDateString("en-GB")}</span></>); return n.href ? <Link key={n.id} href={n.href}>{body}</Link> : <div key={n.id}>{body}</div>; })}</div>
      : <Empty title="You're all caught up">Match results, achievements and announcements will appear here.</Empty>}</>);
}
