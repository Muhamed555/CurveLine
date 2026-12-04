import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { summarize, type Point } from "./curve.ts";

// ---------- errors ----------
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------- db ----------
const SCHEMA = `
create table if not exists projects(
  id text primary key, name text not null, client text not null default '',
  share_hash text unique not null, agent_hash text unique not null, manage_hash text unique not null,
  auto_publish integer not null default 0, created_at text not null);
create table if not exists milestones(
  id text primary key, project_id text not null references projects(id),
  title text not null, note text not null default '', proof_url text,
  planned_date text not null, planned_pct real not null,
  actual_date text, actual_pct real, updated_by text not null, updated_at text not null);
create index if not exists milestones_project on milestones(project_id);
create table if not exists updates(
  id text primary key, project_id text not null references projects(id),
  body text not null, actor text not null, created_at text not null);
create table if not exists pending(
  id text primary key, project_id text not null references projects(id),
  op text not null, actor text not null, created_at text not null);
`;

export function openDb(path: string): DatabaseSync {
  const d = new DatabaseSync(path);
  d.exec("pragma journal_mode = wal; pragma foreign_keys = on;");
  d.exec(SCHEMA);
  return d;
}

const g = globalThis as { __curveline_db?: DatabaseSync };
export const getDb = () => (g.__curveline_db ??= openDb(process.env.CURVELINE_DB ?? "./curveline.db"));

// ---------- validation ----------
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)), "invalid date");
const pct = z.number().min(0).max(100);
// http(s) only: proof_url is rendered as a link, so `javascript:` must never get through.
const url = z.string().max(2000).url().refine((u) => /^https?:\/\//i.test(u), "must be http(s)");

const MilestoneAdd = z.object({
  title: z.string().trim().min(1).max(120),
  note: z.string().max(2000).default(""),
  proof_url: url.nullish(),
  planned_date: date,
  planned_pct: pct,
});
const MilestoneUpdate = z
  .object({
    title: z.string().trim().min(1).max(120),
    note: z.string().max(2000),
    proof_url: url.nullable(),
    planned_date: date,
    planned_pct: pct,
    actual_date: date.nullable(),
    actual_pct: pct.nullable(),
  })
  .partial()
  .strict();
const UpdateAdd = z.object({ body: z.string().trim().min(1).max(2000) });

export const Op = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("milestone.add"), data: MilestoneAdd }),
  z.object({ kind: z.literal("milestone.update"), id: z.string(), data: MilestoneUpdate }),
  z.object({ kind: z.literal("update.add"), data: UpdateAdd }),
]);
export type Op = z.infer<typeof Op>;

// ---------- auth ----------
export type Role = "share" | "agent" | "manage";
export type Project = { id: string; name: string; client: string; auto_publish: number };
export type Auth = { project: Project; role: Role };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const mint = (prefix: string) => `cl_${prefix}_${randomBytes(24).toString("base64url")}`;
const now = () => new Date().toISOString();

export function createProject(d: DatabaseSync, input: { name: string; client?: string; auto_publish?: boolean }) {
  const name = z.string().trim().min(1).max(120).parse(input.name);
  const tokens = { share: mint("share"), agent: mint("agent"), manage: mint("manage") };
  const id = randomUUID();
  d.prepare("insert into projects values (?,?,?,?,?,?,?,?)").run(
    id, name, input.client ?? "", sha(tokens.share), sha(tokens.agent), sha(tokens.manage),
    input.auto_publish ? 1 : 0, now(),
  );
  return { id, tokens }; // plaintext tokens exist only here; the db stores hashes
}

export function authenticate(d: DatabaseSync, token: string | null | undefined): Auth | null {
  if (!token) return null;
  const h = sha(token);
  const r = d
    .prepare("select id,name,client,auto_publish,share_hash,agent_hash,manage_hash from projects where share_hash=?1 or agent_hash=?1 or manage_hash=?1")
    .get(h) as (Project & { share_hash: string; agent_hash: string; manage_hash: string }) | undefined;
  if (!r) return null;
  const role: Role = r.manage_hash === h ? "manage" : r.agent_hash === h ? "agent" : "share";
  return { project: { id: r.id, name: r.name, client: r.client, auto_publish: r.auto_publish }, role };
}

export function requireAuth(d: DatabaseSync, token: string | null | undefined, ...roles: Role[]): Auth {
  const a = authenticate(d, token);
  if (!a) throw new HttpError(401, "invalid token");
  if (roles.length && !roles.includes(a.role)) throw new HttpError(403, `requires role: ${roles.join(" or ")}`);
  return a;
}

// ---------- writes ----------
type Row = Record<string, string | number | null>;

function apply(d: DatabaseSync, projectId: string, op: Op, actor: string): { id: string } {
  const t = now();
  if (op.kind === "milestone.add") {
    const m = op.data;
    const id = randomUUID();
    d.prepare("insert into milestones(id,project_id,title,note,proof_url,planned_date,planned_pct,updated_by,updated_at) values (?,?,?,?,?,?,?,?,?)")
      .run(id, projectId, m.title, m.note, m.proof_url ?? null, m.planned_date, m.planned_pct, actor, t);
    return { id };
  }
  if (op.kind === "milestone.update") {
    const cur = d.prepare("select * from milestones where id=? and project_id=?").get(op.id, projectId) as Row | undefined;
    if (!cur) throw new HttpError(404, "milestone not found");
    const next = { ...cur, ...op.data } as Row;
    if ((next.actual_date == null) !== (next.actual_pct == null))
      throw new HttpError(422, "actual_date and actual_pct must be set together (or both null)");
    d.prepare("update milestones set title=?,note=?,proof_url=?,planned_date=?,planned_pct=?,actual_date=?,actual_pct=?,updated_by=?,updated_at=? where id=?")
      .run(next.title, next.note, next.proof_url, next.planned_date, next.planned_pct, next.actual_date, next.actual_pct, actor, t, op.id);
    return { id: op.id };
  }
  const id = randomUUID();
  d.prepare("insert into updates values (?,?,?,?,?)").run(id, projectId, op.data.body, actor, t);
  return { id };
}

export type SubmitResult = { status: "applied"; id: string } | { status: "queued"; pendingId: string };

/** The single write path. Managers (and auto-publish projects) apply immediately; agents queue for approval. */
export function submit(d: DatabaseSync, auth: Auth, rawOp: unknown, actor: string): SubmitResult {
  if (auth.role === "share") throw new HttpError(403, "read-only token");
  const parsed = Op.safeParse(rawOp);
  if (!parsed.success) throw new HttpError(422, parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const op = parsed.data;
  if (auth.role === "manage" || auth.project.auto_publish) return { status: "applied", ...apply(d, auth.project.id, op, actor) };
  if (op.kind === "milestone.update" && !d.prepare("select 1 from milestones where id=? and project_id=?").get(op.id, auth.project.id))
    throw new HttpError(404, "milestone not found");
  const pendingId = randomUUID();
  d.prepare("insert into pending values (?,?,?,?,?)").run(pendingId, auth.project.id, JSON.stringify(op), actor, now());
  return { status: "queued", pendingId };
}

export function approve(d: DatabaseSync, auth: Auth, pendingId: string) {
  const p = d.prepare("select op,actor from pending where id=? and project_id=?").get(pendingId, auth.project.id) as { op: string; actor: string } | undefined;
  if (!p) throw new HttpError(404, "pending change not found");
  d.exec("begin");
  try {
    const r = apply(d, auth.project.id, Op.parse(JSON.parse(p.op)), p.actor);
    d.prepare("delete from pending where id=?").run(pendingId);
    d.exec("commit");
    return r;
  } catch (e) {
    d.exec("rollback");
    throw e;
  }
}

export function reject(d: DatabaseSync, auth: Auth, pendingId: string) {
  const r = d.prepare("delete from pending where id=? and project_id=?").run(pendingId, auth.project.id);
  if (!r.changes) throw new HttpError(404, "pending change not found");
}

// ---------- reads ----------
export function view(d: DatabaseSync, auth: Auth, today = now().slice(0, 10)) {
  const id = auth.project.id;
  const milestones = d.prepare("select id,title,note,proof_url,planned_date,planned_pct,actual_date,actual_pct,updated_by,updated_at from milestones where project_id=? order by planned_date").all(id).map((r) => ({ ...r })) as Row[]; // node:sqlite rows are null-prototype; Next needs plain objects
  const updates = d.prepare("select body,actor,created_at from updates where project_id=? order by created_at desc limit 50").all(id).map((r) => ({ ...r })) as Row[];
  const planned: Point[] = milestones.map((m) => ({ date: m.planned_date as string, pct: m.planned_pct as number }));
  const actual: Point[] = milestones.filter((m) => m.actual_date != null).map((m) => ({ date: m.actual_date as string, pct: m.actual_pct as number }));
  const pending = auth.role === "manage"
    ? (d.prepare("select id,op,actor,created_at from pending where project_id=? order by created_at").all(id) as { id: string; op: string; actor: string; created_at: string }[]).map((p) => ({ ...p, op: JSON.parse(p.op) as Op }))
    : undefined;
  return {
    project: { name: auth.project.name, client: auth.project.client },
    today, milestones, updates, planned, actual, summary: summarize(planned, actual, today), pending,
  };
}
export type View = ReturnType<typeof view>;
