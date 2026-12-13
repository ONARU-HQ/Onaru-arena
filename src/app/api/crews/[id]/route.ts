import { getCrew } from "@/lib/data"; import { ok, fail } from "@/lib/api";
export const dynamic = "force-dynamic";
export const GET = async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const c = await getCrew((await params).id);
  return c ? ok(c, { cache: true }) : fail("not_found", 404);
};
