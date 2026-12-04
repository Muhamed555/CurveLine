import { getDb, requireAuth, submit } from "@/lib/core";
import { actorOf, bearer, readJson, respond } from "@/lib/http";

export const PATCH = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async () => {
    const d = getDb();
    const auth = requireAuth(d, bearer(req), "agent", "manage");
    return submit(d, auth, { kind: "milestone.update", id: (await params).id, data: await readJson(req) }, actorOf(req, auth));
  }, 202);
