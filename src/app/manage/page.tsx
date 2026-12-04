import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { approve, getDb, HttpError, reject, requireAuth, view } from "@/lib/core";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

async function decide(form: FormData) {
  "use server";
  const token = String(form.get("token"));
  let error = "";
  try {
    const auth = requireAuth(getDb(), token, "manage");
    const id = String(form.get("id"));
    if (form.get("act") === "approve") approve(getDb(), auth, id);
    else reject(getDb(), auth, id);
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    error = e.message;
  }
  revalidatePath("/manage");
  if (error) redirect(`/manage?token=${encodeURIComponent(token)}&error=${encodeURIComponent(error)}`);
}

// ponytail: the manage token rides in the query string. Fine for one trusted manager;
// move to a cookie session when you add real user accounts.
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  const auth = (() => { try { return requireAuth(getDb(), token, "manage"); } catch { return null; } })();
  if (!auth || !token) return <main className="narrow"><h1>Manage</h1><p className="mute">Open this page with <code>?token=&lt;manage token&gt;</code>.</p></main>;
  const v = view(getDb(), auth);
  return (
    <main className="narrow">
      <h1>{v.project.name}</h1>
      <p className="mute">Changes proposed by agents wait here until you approve them.</p>
      {error && <p role="alert" style={{ color: "#b00020" }}>{error}</p>}
      {v.pending?.length === 0 && <p style={{ marginTop: 24 }}>Nothing waiting for review.</p>}
      {v.pending?.map((p) => (
        <div className="card" style={{ marginTop: 16 }} key={p.id}>
          <div className="mute">{p.op.kind} · from <b>{p.actor}</b> · {p.created_at.slice(0, 16).replace("T", " ")}</div>
          <pre>{JSON.stringify("data" in p.op ? p.op.data : p.op, null, 2)}</pre>
          <form action={decide} style={{ display: "flex", gap: 8 }}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="id" value={p.id} />
            <button className="primary" name="act" value="approve">Approve</button>
            <button name="act" value="reject">Reject</button>
          </form>
        </div>
      ))}
    </main>
  );
}
