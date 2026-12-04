# Curveline

[![CI](https://github.com/Muhamed555/curveline/actions/workflows/ci.yml/badge.svg)](https://github.com/Muhamed555/curveline/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-e8531f.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%E2%89%A522.13-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![MCP](https://img.shields.io/badge/MCP-server-1a1a17)](https://modelcontextprotocol.io)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/Muhamed555/curveline/pulls)
[![GitHub stars](https://img.shields.io/github/stars/Muhamed555/curveline?style=flat&logo=github)](https://github.com/Muhamed555/curveline/stargazers)

**A progress curve you can show your client, kept current by you or your agents.**

Most project tools are built for the team. Curveline is built for the meeting where you show the client where things stand:
planned vs actual on one curve, a proof (demo, PR, screenshot) behind every milestone, and an honest forecast.
It ships with an [MCP](https://modelcontextprotocol.io) server, so an AI agent that does the work can report its own progress.
Agent changes wait for your approval before the client sees them.

![Curveline client page](docs/screenshot.png)

## How it works

- **Milestones are points on the curve.** Each has a planned date and planned cumulative %, and once delivered, an actual date and actual %.
- **Plan vs actual.** The dashed line is the plan, the solid line is what happened, the dotted line is a forecast from your average velocity so far.
- **One link for the client.** A read-only URL, no login. It opens on just the curve: hover a point for a quick look, click it for the full details and proof. The summary and updates sit under a collapsed section. It only ever shows approved changes.
- **Agents propose, humans approve.** Writes with an agent token go to a review queue (`/manage`). Writes with a manage token apply immediately.

| Token | Can do | Used by |
|---|---|---|
| `share` | Read the public view | Your client (it's in the link) |
| `agent` | Propose changes (queued for review) | MCP server, CI, scripts |
| `manage` | Apply changes, approve or reject the queue | You |

Set `auto_publish` on a project (`--auto-publish`) if you trust your agents and want their changes to apply immediately.

## Quick start

Requires Node.js 22.13+ (uses the built-in `node:sqlite`, so there is no database to install).

```bash
git clone https://github.com/Muhamed555/curveline && cd curveline
npm install
npm run project:create -- "Website rebuild" "Contoso Ltd" --demo   # prints your links and tokens, once
npm run dev
```

Open the **client link** it printed. Drop `--demo` to start with an empty project.
Data lives in `./curveline.db` (override with `CURVELINE_DB`).

## Connect an agent (MCP)

Give the agent the project's **agent token**. Its changes queue up at `/manage?token=<manage token>` for you to approve.

```bash
claude mcp add curveline \
  --env CURVELINE_URL=http://localhost:3000 \
  --env CURVELINE_TOKEN=<agent token> \
  --env CURVELINE_ACTOR="claude" \
  -- npx tsx /absolute/path/to/curveline/mcp/server.ts
```

Or in any MCP client's config:

```json
{
  "mcpServers": {
    "curveline": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/curveline/mcp/server.ts"],
      "env": { "CURVELINE_URL": "http://localhost:3000", "CURVELINE_TOKEN": "<agent token>", "CURVELINE_ACTOR": "claude" }
    }
  }
}
```

Tools: `get_project`, `add_milestone`, `update_milestone` (set `actual_date` and `actual_pct` to mark one delivered), `attach_proof`, `post_update`.
`CURVELINE_ACTOR` is the name shown in the audit trail.

## HTTP API

The web app and the MCP server are both thin clients of this API. Auth is `Authorization: Bearer <token>`; an optional `X-Actor` header names who made a change.

| Method | Path | Role | |
|---|---|---|---|
| `POST` | `/api/projects` | admin (`CURVELINE_ADMIN_TOKEN`) | Create a project; returns the three tokens once |
| `GET` | `/api/project` | any | Milestones, curve points, summary, updates (+ pending queue for `manage`) |
| `POST` | `/api/milestones` | agent, manage | `{title, planned_date, planned_pct, note?, proof_url?}` |
| `PATCH` | `/api/milestones/:id` | agent, manage | Any milestone field; `actual_date` + `actual_pct` together |
| `POST` | `/api/updates` | agent, manage | `{body}` |
| `POST` / `DELETE` | `/api/pending/:id` | manage | Approve / reject a queued change |

Writes return `202` with `{status: "queued", pendingId}` or `{status: "applied", id}`.

## Security notes

- Tokens are random and stored as SHA-256 hashes. They are shown once, at creation.
- The shared page always renders the public view, whatever token is in the URL, and is marked `noindex`.
- `proof_url` must be `http(s)`. All input is validated with zod; request bodies are capped at 64 KB.
- **Known limits.** No rate limiting yet (put it behind a reverse proxy if exposed). The manage page takes its token from the query string, fine for one trusted manager, but move to sessions before adding accounts. Tokens can't be rotated yet.
- SQLite needs a persistent disk, so deploy on a VPS or container with a volume, not a serverless platform.

## Development

```bash
npm test          # curve math, permissions, approval queue, validation
npm run typecheck
npm run build
```

Layout: `src/lib/curve.ts` (pure curve math), `src/lib/core.ts` (data, auth and the single write path), `src/app/api` (HTTP), `src/app/p` (client page), `src/app/manage` (review queue), `mcp/server.ts` (MCP).

## Roadmap

- Delete milestones, rotate tokens
- Postgres adapter for hosted deployments
- GitHub / Linear sync as a progress source
- Milestone templates (software release, website build, event)
- Webhooks and email when a milestone changes

## License

[MIT](LICENSE)
