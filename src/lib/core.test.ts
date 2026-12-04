import test from "node:test";
import assert from "node:assert/strict";
import { openDb, createProject, requireAuth, submit, approve, reject, view, HttpError } from "./core.ts";

const setup = () => {
  const d = openDb(":memory:");
  const { tokens } = createProject(d, { name: "Demo" });
  return { d, tokens, share: requireAuth(d, tokens.share), agent: requireAuth(d, tokens.agent), manage: requireAuth(d, tokens.manage) };
};
const ms = { kind: "milestone.add", data: { title: "Kickoff", planned_date: "2026-01-01", planned_pct: 0 } };

test("tokens map to roles; bad token rejected", () => {
  const { d, share, agent, manage } = setup();
  assert.deepEqual([share.role, agent.role, manage.role], ["share", "agent", "manage"]);
  assert.throws(() => requireAuth(d, "nope"), (e) => e instanceof HttpError && e.status === 401);
});

test("share token is read-only", () => {
  const { d, share } = setup();
  assert.throws(() => submit(d, share, ms, "x"), (e) => e instanceof HttpError && e.status === 403);
});

test("agent writes queue; nothing is public until approved", () => {
  const { d, agent, manage, share } = setup();
  const r = submit(d, agent, ms, "claude");
  assert.equal(r.status, "queued");
  assert.equal(view(d, share).milestones.length, 0);
  assert.equal(view(d, manage).pending?.length, 1);
  approve(d, manage, (r as { pendingId: string }).pendingId);
  const v = view(d, share);
  assert.equal(v.milestones.length, 1);
  assert.equal(v.milestones[0].updated_by, "claude"); // actor preserved through approval
  assert.equal(view(d, manage).pending?.length, 0);
});

test("reject drops the change; manage writes apply immediately", () => {
  const { d, agent, manage, share } = setup();
  reject(d, manage, (submit(d, agent, ms, "claude") as { pendingId: string }).pendingId);
  assert.equal(view(d, share).milestones.length, 0);
  assert.equal(submit(d, manage, ms, "sara").status, "applied");
  assert.equal(view(d, share).milestones.length, 1);
});

test("validation: javascript: proof urls, bad pct, half-set actuals", () => {
  const { d, manage } = setup();
  const bad = (data: object) => assert.throws(() => submit(d, manage, { kind: "milestone.add", data: { ...ms.data, ...data } }, "x"), (e) => e instanceof HttpError && e.status === 422);
  bad({ proof_url: "javascript:alert(1)" });
  bad({ planned_pct: 120 });
  bad({ planned_date: "2026-13-45" });
  const { id } = submit(d, manage, ms, "x") as { id: string };
  assert.throws(() => submit(d, manage, { kind: "milestone.update", id, data: { actual_pct: 10 } }, "x"), (e) => e instanceof HttpError && e.status === 422);
});

test("tokens from another project cannot touch this project's milestones", () => {
  const { d, manage } = setup();
  const other = requireAuth(d, createProject(d, { name: "Other" }).tokens.manage);
  const { id } = submit(d, manage, ms, "x") as { id: string };
  assert.throws(() => submit(d, other, { kind: "milestone.update", id, data: { title: "hax" } }, "x"), (e) => e instanceof HttpError && e.status === 404);
});
