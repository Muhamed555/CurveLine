import { notFound } from "next/navigation";
import { authenticate, getDb, view } from "@/lib/core";
import Curve from "@/components/Curve";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } }; // share links are secrets

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const auth = authenticate(getDb(), (await params).token);
  if (!auth) notFound();
  // Whatever token is in the URL, render the *public* view: never leak drafts on a shareable page.
  const v = view(getDb(), { ...auth, role: "share" });
  const s = v.summary;
  const fmt = (d: string | null) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "—");
  return (
    <main className="center">
      <p className="mute title">{v.project.name}{v.project.client && ` · for ${v.project.client}`}</p>
      {v.milestones.length ? <Curve v={v} /> : <p className="mute">No milestones yet.</p>}
      <details className="more">
        <summary>Summary &amp; updates</summary>
        <div className="stats">
          <div><span className="big">{Math.round(s.pct)}%</span><span className="mute">complete</span></div>
          <div>
            <span className={`big ${s.daysBehind && s.daysBehind > 0 ? "behind" : ""}`}>
              {s.daysBehind == null ? "—" : s.daysBehind === 0 ? "On plan" : `${Math.abs(s.daysBehind)} day${Math.abs(s.daysBehind) === 1 ? "" : "s"}`}
            </span>
            <span className="mute">{s.daysBehind == null || s.daysBehind === 0 ? "vs plan" : s.daysBehind > 0 ? "behind plan" : "ahead of plan"}</span>
          </div>
          <div><span className="big">{fmt(s.forecastDate)}</span><span className="mute">forecast finish (plan: {fmt(s.plannedEnd)})</span></div>
        </div>
        <div className="feed">
          <h4>Latest updates</h4>
          {v.updates.length === 0 && <p className="mute">Nothing yet.</p>}
          {v.updates.map((u, i) => (
            <div className="row" key={i}>
              <small>{fmt((u.created_at as string).slice(0, 10))} · {u.actor}</small>
              {u.body}
            </div>
          ))}
        </div>
      </details>
    </main>
  );
}
