// Usage: npm run project:create -- "Name" ["Client"] [--demo] [--auto-publish]
import { createProject, getDb, requireAuth, submit } from "../src/lib/core.ts";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const [name, client = ""] = args.filter((a) => !a.startsWith("--"));
if (!name) {
  console.error('Usage: npm run project:create -- "Name" ["Client"] [--demo] [--auto-publish]');
  process.exit(1);
}

const d = getDb();
const { tokens } = createProject(d, { name, client, auto_publish: flags.has("--auto-publish") });

if (flags.has("--demo")) {
  const manage = requireAuth(d, tokens.manage);
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  // [title, note, planned offset, planned %, actual offset | null, actual %]
  const rows: [string, string, number, number, number | null, number | null][] = [
    ["Kickoff", "Scope and success criteria agreed.", -60, 0, -60, 0],
    ["Design approved", "Client signed off the new layout.", -42, 15, -41, 16],
    ["Auth + dashboard", "Sign-in and the main dashboard are live on staging.", -21, 45, -17, 38],
    ["Payments live", "Checkout works end to end with test cards.", -4, 72, -4, 62],
    ["Beta", "Invite the first 20 customers.", 8, 90, null, null],
    ["Launch", "Public launch.", 14, 100, null, null],
  ];
  for (const [title, note, po, pp, ao, ap] of rows) {
    const r = submit(d, manage, { kind: "milestone.add", data: { title, note, planned_date: day(po), planned_pct: pp } }, "seed");
    if (ao !== null && r.status === "applied")
      submit(d, manage, { kind: "milestone.update", id: r.id, data: { actual_date: day(ao), actual_pct: ap } }, "seed");
  }
  submit(d, manage, { kind: "update.add", data: { body: "Merged 3 PRs; cart totals now match invoice rounding." } }, "demo-agent");
}

const base = process.env.CURVELINE_URL ?? "http://localhost:3000";
console.log(`
Project created. Tokens are shown once, store them now.

  Client link (read-only):   ${base}/p/${tokens.share}
  Manager page:              ${base}/manage?token=${tokens.manage}

  Agent token (queues drafts):  ${tokens.agent}
  Manage token (applies now):   ${tokens.manage}
`);
