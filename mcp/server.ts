// Curveline MCP server (stdio). A thin client of the REST API: all validation and
// permission rules live in one place (src/lib/core.ts), not here.
//
//   CURVELINE_URL    base URL of your Curveline instance (default http://localhost:3000)
//   CURVELINE_TOKEN  the project's *agent* token (writes queue for human approval)
//   CURVELINE_ACTOR  name shown in the audit trail (default "mcp-agent")
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const base = (process.env.CURVELINE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const token = process.env.CURVELINE_TOKEN;
const actor = process.env.CURVELINE_ACTOR ?? "mcp-agent";
if (!token) {
  console.error("CURVELINE_TOKEN is required");
  process.exit(1);
}

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "x-actor": actor },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  const text = JSON.stringify(json, null, 2);
  return { content: [{ type: "text" as const, text }], isError: !res.ok };
}

const date = z.string().describe("YYYY-MM-DD");
const pct = z.number().min(0).max(100).describe("Cumulative progress, 0-100");
const server = new McpServer({ name: "curveline", version: "0.1.0" });

server.registerTool(
  "get_project",
  { description: "Read the project: milestones, plan vs actual points, summary (percent, days behind, forecast) and recent updates." },
  () => call("GET", "/api/project"),
);

server.registerTool(
  "add_milestone",
  {
    description: "Propose a new milestone on the plan. Changes by agents are queued until a human approves them.",
    inputSchema: { title: z.string(), planned_date: date, planned_pct: pct, note: z.string().optional(), proof_url: z.string().url().optional() },
  },
  (args) => call("POST", "/api/milestones", args),
);

server.registerTool(
  "update_milestone",
  {
    description: "Propose a change to a milestone. To mark one delivered, set actual_date and actual_pct together.",
    inputSchema: {
      id: z.string(), title: z.string().optional(), note: z.string().optional(),
      planned_date: date.optional(), planned_pct: pct.optional(),
      actual_date: date.nullable().optional(), actual_pct: pct.nullable().optional(),
    },
  },
  ({ id, ...data }) => call("PATCH", `/api/milestones/${encodeURIComponent(id)}`, data),
);

server.registerTool(
  "attach_proof",
  {
    description: "Attach evidence (PR, demo, screenshot, deploy URL; http/https only) to a milestone.",
    inputSchema: { id: z.string(), proof_url: z.string().url(), note: z.string().optional() },
  },
  ({ id, ...data }) => call("PATCH", `/api/milestones/${encodeURIComponent(id)}`, data),
);

server.registerTool(
  "post_update",
  { description: "Post a short progress note to the project timeline.", inputSchema: { body: z.string().max(2000) } },
  (args) => call("POST", "/api/updates", args),
);

await server.connect(new StdioServerTransport());
