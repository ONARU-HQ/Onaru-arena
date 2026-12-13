import { getTimeline } from "@/lib/data"; import { ok } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = async (_: Request, { params }: { params: Promise<{ id: string }> }) => ok({ events: await getTimeline((await params).id) }, { cache: true });
