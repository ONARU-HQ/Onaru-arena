import { getMatch } from "@/lib/data"; import { ok, fail } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const m = await getMatch((await params).id);
  return m ? ok(m, { cache: true }) : fail("not_found", 404);
};
