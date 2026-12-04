import { getDb, requireAuth, submit } from "@/lib/core";
import { actorOf, bearer, readJson, respond } from "@/lib/http";

export const POST = (req: Request) =>
  respond(async () => {
    const d = getDb();
    const auth = requireAuth(d, bearer(req), "agent", "manage");
    return submit(d, auth, { kind: "milestone.add", data: await readJson(req) }, actorOf(req, auth));
  }, 202);
