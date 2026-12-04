import { approve, getDb, reject, requireAuth } from "@/lib/core";
import { bearer, respond } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  respond(async () => approve(getDb(), requireAuth(getDb(), bearer(req), "manage"), (await params).id));

export const DELETE = (req: Request, { params }: Ctx) =>
  respond(async () => (reject(getDb(), requireAuth(getDb(), bearer(req), "manage"), (await params).id), { ok: true }));
