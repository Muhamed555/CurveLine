import { timingSafeEqual } from "node:crypto";
import { createProject, getDb, HttpError } from "@/lib/core";
import { bearer, readJson, respond } from "@/lib/http";

// Creating projects is an operator action, gated by CURVELINE_ADMIN_TOKEN.
export const POST = (req: Request) =>
  respond(async () => {
    const admin = process.env.CURVELINE_ADMIN_TOKEN;
    if (!admin) throw new HttpError(503, "CURVELINE_ADMIN_TOKEN is not set");
    const [a, b] = [Buffer.from(bearer(req) ?? ""), Buffer.from(admin)];
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(401, "invalid admin token");
    return createProject(getDb(), (await readJson(req)) as { name: string });
  }, 201);
