import { PollOrder } from "@/components/PollOrder";
export const dynamic = "force-dynamic";
export default async function Return({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  if (!order || !/^[0-9a-f-]{36}$/.test(order)) return <p className="muted">Missing order.</p>;
  return (<><h1>Payment</h1><PollOrder order={order} /></>);
}
