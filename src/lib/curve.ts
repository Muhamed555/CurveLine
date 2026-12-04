// Pure curve math. No I/O, so it is trivially testable.
export type Point = { date: string; pct: number }; // date = YYYY-MM-DD

const DAY = 86_400_000;
export const toDay = (d: string) => Date.parse(d + "T00:00:00Z") / DAY;
export const fromDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);

const sorted = (pts: Point[]) => [...pts].sort((a, b) => toDay(a.date) - toDay(b.date));

/** Linear interpolation of pct at a given day. Clamped to the first/last point. */
export function pctAt(pts: Point[], date: string): number {
  const p = sorted(pts);
  if (!p.length) return 0;
  const t = toDay(date);
  if (t <= toDay(p[0].date)) return p[0].pct;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [toDay(p[i - 1].date), toDay(p[i].date)];
    if (t <= b) return b === a ? p[i].pct : p[i - 1].pct + ((p[i].pct - p[i - 1].pct) * (t - a)) / (b - a);
  }
  return p[p.length - 1].pct;
}

/** First date the plan reaches `pct`, or null if it never does. */
export function dateForPct(pts: Point[], pct: number): string | null {
  const p = sorted(pts);
  for (let i = 0; i < p.length; i++) {
    if (p[i].pct >= pct) {
      if (i === 0 || p[i].pct === p[i - 1].pct) return p[i].date;
      const [a, b] = [toDay(p[i - 1].date), toDay(p[i].date)];
      return fromDay(Math.round(a + ((b - a) * (pct - p[i - 1].pct)) / (p[i].pct - p[i - 1].pct)));
    }
  }
  return null;
}

export type Summary = {
  pct: number;
  /** Positive = behind plan, negative = ahead. null if the plan has no data yet. */
  daysBehind: number | null;
  /** Linear forecast from average velocity so far. null if there is no velocity yet. */
  forecastDate: string | null;
  plannedEnd: string | null;
};

export function summarize(planned: Point[], actual: Point[], today: string): Summary {
  const a = sorted(actual);
  const last = a[a.length - 1];
  const pct = last?.pct ?? 0;
  const plannedEnd = sorted(planned).at(-1)?.date ?? null;
  const planDate = dateForPct(planned, pct);
  const daysBehind = planDate ? Math.round(toDay(today) - toDay(planDate)) : null;
  let forecastDate: string | null = null;
  if (a.length >= 2 && pct > a[0].pct) {
    const velocity = (pct - a[0].pct) / (toDay(last.date) - toDay(a[0].date)); // pct per day
    if (velocity > 0) forecastDate = pct >= 100 ? last.date : fromDay(Math.ceil(toDay(last.date) + (100 - pct) / velocity));
  }
  return { pct, daysBehind, forecastDate, plannedEnd };
}
