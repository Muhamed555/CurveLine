import { ZodError } from "zod";
import { HttpError, type Auth } from "./core.ts";

export const bearer = (req: Request) => req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;

/** Who made the change. Self-declared (shown in the audit trail), never used for access control. */
export const actorOf = (req: Request, auth: Auth) =>
  req.headers.get("x-actor")?.replace(/[^\w .@-]/g, "").trim().slice(0, 40) || (auth.role === "manage" ? "manager" : "agent");

export async function readJson(req: Request): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > 65_536) throw new HttpError(413, "body too large");
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "invalid JSON");
  }
}

export async function respond(fn: () => unknown | Promise<unknown>, status = 200): Promise<Response> {
  try {
    return Response.json(await fn(), { status });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof ZodError) return Response.json({ error: e.issues.map((i) => i.message).join("; ") }, { status: 422 });
    console.error(e);
    return Response.json({ error: "internal error" }, { status: 500 });
  }
}
