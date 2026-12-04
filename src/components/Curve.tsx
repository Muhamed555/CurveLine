"use client";
import { useState } from "react";
import { fromDay, toDay } from "@/lib/curve";
import type { View } from "@/lib/core";

const W = 700, H = 380, L = 62, R = 36, T = 16, B = 32;
const fmt = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default function Curve({ v }: { v: View }) {
  const ms = v.milestones;
  const [sel, setSel] = useState<string | null>(null); // clicked: details open
  const [hov, setHov] = useState<string | null>(null); // hovered/focused: tooltip only
  const { summary: s } = v;
  const days = [...v.planned, ...v.actual].map((p) => toDay(p.date)).concat(toDay(v.today), s.forecastDate ? [toDay(s.forecastDate)] : []);
  const [lo, hi] = [Math.min(...days), Math.max(...days)];
  const X = (d: string) => L + ((W - L - R) * (toDay(d) - lo)) / Math.max(hi - lo, 1);
  const Y = (p: number) => T + (H - T - B) * (1 - p / 100);
  const line = (pts: { date: string; pct: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${X(p.date)} ${Y(p.pct)}`).join(" ");
  const last = v.actual.at(-1);
  const ticks = [0, 1, 2, 3].map((i) => fromDay(Math.round(lo + ((hi - lo) * i) / 3)));
  const chosen = ms.find((m) => m.id === sel);
  const tipM = ms.find((m) => m.id === hov);
  const pos = (m: (typeof ms)[number]) =>
    m.actual_date != null ? { x: X(m.actual_date as string), y: Y(m.actual_pct as number) } : { x: X(m.planned_date as string), y: Y(m.planned_pct as number) };
  const tip = tipM && pos(tipM);

  return (
    <div onKeyDown={(e) => e.key === "Escape" && setSel(null)}>
      <div className="plot">
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Progress ${s.pct}% complete`}>
        {[0, 25, 50, 75, 100].map((p) => (
          <g key={p}>
            <line x1={L} x2={W - R} y1={Y(p)} y2={Y(p)} stroke="#dcd8cc" />
            <text x={L - 8} y={Y(p) + 6} textAnchor="end">{p}%</text>
          </g>
        ))}
        {ticks.map((t) => <text key={t} x={X(t)} y={H - 8} textAnchor="middle">{fmt(t)}</text>)}
        <path d={line(v.planned)} fill="none" stroke="#999" strokeWidth={2} strokeDasharray="6 5" />
        <path d={line(v.actual)} fill="none" stroke="#e8531f" strokeWidth={4} strokeLinejoin="round" />
        {last && s.forecastDate && s.pct < 100 && (
          <path d={`M${X(last.date)} ${Y(last.pct)} L${X(s.forecastDate)} ${Y(100)}`} stroke="#e8531f" strokeWidth={2} strokeDasharray="2 5" />
        )}
        <line x1={X(v.today)} x2={X(v.today)} y1={T} y2={H - B} stroke="#1a1a17" strokeDasharray="3 4" />
        <text x={X(v.today) + 6} y={T + 12} className="lbl" fontWeight={600}>Today</text>
        {ms.map((m) => {
          const done = m.actual_date != null;
          const [cx, cy] = done ? [X(m.actual_date as string), Y(m.actual_pct as number)] : [X(m.planned_date as string), Y(m.planned_pct as number)];
          const pick = () => setSel((cur) => (cur === m.id ? null : (m.id as string)));
          return (
            <g key={m.id as string} role="button" tabIndex={0} aria-label={`${m.title}${done ? ", delivered" : ", upcoming"}`}
               onClick={pick} onMouseEnter={() => setHov(m.id as string)} onMouseLeave={() => setHov(null)}
               onFocus={() => setHov(m.id as string)} onBlur={() => setHov(null)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick())}>
              <circle cx={cx} cy={cy} r={16} fill="transparent" />
              {sel === m.id && <circle className="ring" cx={cx} cy={cy} r={13} fill="none" stroke="#1a1a17" strokeWidth={2} />}
              <circle cx={cx} cy={cy} r={7} fill={done ? "#e8531f" : "#f6f4ef"} stroke="#e8531f" strokeWidth={done ? 3 : 2.5} />
            </g>
          );
        })}
      </svg>
      {tipM && tip && (
        <div className={`tip ${tip.x > W * 0.6 ? "left" : ""}`} style={{ left: `${(tip.x / W) * 100}%`, top: `${(tip.y / H) * 100}%` }} role="tooltip">
          <b>{tipM.title}</b>
          <span>
            {tipM.actual_date ? `Delivered ${fmt(tipM.actual_date as string)} · ${tipM.actual_pct}%` : `Planned ${fmt(tipM.planned_date as string)} · ${tipM.planned_pct}%`}
          </span>
        </div>
      )}
      </div>
      <div className="legend">
        <span><b style={{ color: "#e8531f" }}>━</b> Actual</span>
        <span>┅ Planned</span>
        <span>● Delivered &nbsp; ○ Upcoming</span>
      </div>
      {chosen && (
        <div className="card" style={{ marginTop: 20 }}>
          <div className="mute">
            {chosen.actual_date ? `Delivered ${fmt(chosen.actual_date as string)} · ${chosen.actual_pct}%` : `Planned ${fmt(chosen.planned_date as string)} · ${chosen.planned_pct}%`}
          </div>
          <button className="close" onClick={() => setSel(null)} aria-label="Close details">×</button>
          <h3>{chosen.title}</h3>
          {chosen.note && <p>{chosen.note}</p>}
          {chosen.proof_url && <p><a className="btn" href={chosen.proof_url as string} target="_blank" rel="noopener noreferrer">View proof ↗</a></p>}
          <p className="mute">Last updated by {chosen.updated_by}</p>
        </div>
      )}
    </div>
  );
}
