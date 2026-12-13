"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function FollowButton({ crewId, initial, signedIn }: { crewId: string; initial: boolean; signedIn: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button className={`btn${on ? "" : " primary"}`} disabled={pending} onClick={() => {
      if (!signedIn) return router.push(`/login?next=${encodeURIComponent(`/crews/${crewId}`)}`);
      start(async () => {
        const r = await fetch("/api/favorites", { method: on ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ target_type: "CREW", target_id: crewId }) });
        if (r.ok) setOn(!on);
      });
    }}>{on ? "Following" : "Follow crew"}</button>
  );
}
