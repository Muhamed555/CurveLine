import test from "node:test";
import assert from "node:assert/strict";
import { pctAt, dateForPct, summarize } from "./curve.ts";

const plan = [
  { date: "2026-01-01", pct: 0 },
  { date: "2026-01-11", pct: 50 },
  { date: "2026-01-21", pct: 100 },
];

test("pctAt interpolates and clamps", () => {
  assert.equal(pctAt(plan, "2026-01-06"), 25);
  assert.equal(pctAt(plan, "2025-12-01"), 0);
  assert.equal(pctAt(plan, "2027-01-01"), 100);
});

test("dateForPct inverts the plan", () => {
  assert.equal(dateForPct(plan, 25), "2026-01-06");
  assert.equal(dateForPct(plan, 100), "2026-01-21");
  assert.equal(dateForPct(plan, 101), null);
});

test("summarize: behind plan, forecast from velocity", () => {
  const actual = [{ date: "2026-01-01", pct: 0 }, { date: "2026-01-11", pct: 25 }];
  const s = summarize(plan, actual, "2026-01-11");
  assert.equal(s.pct, 25);
  assert.equal(s.daysBehind, 5); // plan reached 25% on Jan 6
  assert.equal(s.forecastDate, "2026-02-10"); // 2.5%/day -> 30 more days
  assert.equal(s.plannedEnd, "2026-01-21");
});

test("summarize: empty actuals", () => {
  const s = summarize(plan, [], "2026-01-05");
  assert.deepEqual([s.pct, s.forecastDate], [0, null]);
});
