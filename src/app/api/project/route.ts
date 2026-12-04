import { getDb, requireAuth, view } from "@/lib/core";
import { bearer, respond } from "@/lib/http";

export const GET = (req: Request) => respond(() => view(getDb(), requireAuth(getDb(), bearer(req))));
