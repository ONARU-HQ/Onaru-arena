import Link from "next/link";
import { notFound } from "next/navigation";
import { getBroadcast, getFlags, getMatch } from "@/lib/data";
import { ScoreBoard } from "@/components/ScoreBoard";
import { Empty } from "@/components/ui";
export const dynamic = "force-dynamic";

/** Only embed from known stream hosts. */
const ALLOWED = [/^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//, /^https:\/\/player\.twitch\.tv\//];
export default async function Watch({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const m = await getMatch(matchId);
  if (!m) notFound();
  const [b, flags] = await Promise.all([getBroadcast(matchId), getFlags()]);
  const embeddable = b && flags.livestreams && ALLOWED.some((r) => r.test(b.embed_url));
  return (<>
    <div><Link className="muted" href={`/live/${m.id}`}>← Match centre</Link></div>
    {embeddable ? <div className="embed"><iframe src={b!.embed_url} title="Match livestream" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
      : <Empty title="No livestream for this match">Follow the live score below. A stream appears here when one is scheduled.</Empty>}
    <ScoreBoard match={m} />
  </>);
}
