"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
export function PollOrder({ order }: { order: string }) {
  const [status, setStatus] = useState("PENDING");
  useEffect(() => {
    let n = 0;
    const t = setInterval(async () => {
      n++;
      const r = await fetch(`/api/tokens/order?id=${order}`).then((x) => x.json()).catch(() => null);
      if (r?.status) setStatus(r.status);
      if ((r?.status && r.status !== "PENDING") || n > 40) clearInterval(t);
    }, 3000);
    return () => clearInterval(t);
  }, [order]);
  return (
    <div className="card pad" role="status">
      {status === "PAID" ? <><h2>Payment received</h2><p className="muted">Your ONARU tokens are in your wallet.</p></>
        : status === "PENDING" ? <><h2>Confirming your payment…</h2><p className="muted">This usually takes a few seconds. You can leave this page; your tokens will appear in your wallet once TRYSA confirms.</p></>
        : <><h2>Payment not completed</h2><p className="muted">You have not been charged for this order. If money left your account, contact support with order {order.slice(0, 8)}.</p></>}
      <Link className="btn primary" href="/wallet">Back to wallet</Link>
    </div>);
}
