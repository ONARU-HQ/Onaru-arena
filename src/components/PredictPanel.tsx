"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Match } from "@/lib/match";
import { clock, predictionsOpen, sortedScores } from "@/lib/match";
import { useLiveMatch } from "./useLiveMatch";
import { CrewCrest } from "./CrewCrest";
import { IconEdit } from "./icons";

const messages: Record<string, string> = {
  predictions_closed: "Predictions for this match have closed.",
  predictions_disabled: "Predictions are paused right now.",
  prediction_rate_limited: "Too many predictions this hour. Try again later.",
  unauthorized: "Please sign in to predict.",
};

/** Free spectator prediction. The server (API + database trigger) enforces the cutoff — this timer is display only. */
export function PredictPanel({ match: initial, mine, signedIn, split }: { match: Match; mine: string | null; signedIn: boolean; split?: Record<string, number> | null }) {
  const router = useRouter();
  const { match: m, now } = useLiveMatch(initial);
  const [choice, setChoice] = useState<string | null>(mine);
  const [saved, setSaved] = useState<string | null>(mine);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const open = predictionsOpen(m, now);
  const closesIn = m.predictions_close_at && m.status === "LIVE" ? Math.max(0, Math.floor((Date.parse(m.predictions_close_at) - now) / 1000)) : null;
  const [a, b] = sortedScores(m);
  const crews = [a, b].filter(Boolean).map((s) => s!.crew);

  const submit = () => {
    if (!choice) return;
    if (!signedIn) { router.push(`/login?next=${encodeURIComponent(`/predict/${m.id}`)}`); return; }
    setError(null);
    start(async () => {
      const r = await fetch("/api/predictions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ match_id: m.id, type: "MATCH_WINNER", choice }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) { setError(messages[body.error] ?? "Could not save your prediction."); return; }
      setSaved(choice);
      router.refresh();
    });
  };

  return (
    <section className="card pad" aria-label="Spectator prediction">
      <div className="row between"><h3>Spectator Prediction</h3>{closesIn != null && open && <span className="tag-closes">Closes in {clock(closesIn)}</span>}</div>
      <p style={{ margin: "6px 0 14px" }}>Which crew will win this match?</p>
      {crews.length < 2 ? <div className="muted">Crews are confirmed when the match starts.</div> : (
        <div className="choices" role="group" aria-label="Choose the winning crew">
          {crews.map((c) => (
            <button key={c.slug} className="choice" aria-pressed={choice === c.slug} disabled={!open || pending} onClick={() => setChoice(c.slug)}>
              <span className="nm"><CrewCrest crew={c} small />{c.name}</span>
              {split && <span className="pct">{split[c.slug] ?? 0}%</span>}
              {split && <span className="pbar" aria-hidden><i style={{ width: `${split[c.slug] ?? 0}%` }} /></span>}
              {choice === c.slug && <span className="tick" aria-hidden>✓</span>}
            </button>
          ))}
        </div>
      )}
      {saved && choice !== null && <div className="mine"><span className="muted">Your Prediction: <b>{crews.find((c) => c.slug === saved)?.name ?? saved}</b></span>{open && <button className="row linkbtn" onClick={() => setChoice(null)}><IconEdit width={16} height={16} />Edit</button>}</div>}
      {error && <p className="err" role="alert">{error}</p>}
      {!open ? <p className="muted" style={{ marginTop: 12 }}>{m.status === "ENDED" ? "This match has ended." : "Predictions are closed for this match."}</p> : (
        <button className="btn primary block" style={{ marginTop: 14 }} disabled={!choice || pending || choice === saved} onClick={submit}>
          {pending ? "Saving…" : !signedIn ? "Sign in to predict" : saved ? "Update prediction" : "Lock in prediction"}
        </button>
      )}
    </section>
  );
}
