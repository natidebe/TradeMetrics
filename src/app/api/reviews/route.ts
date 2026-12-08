import { journal } from "@/lib/supabase/server";
import { reviewRow } from "@/lib/schemas";
import { MIGRATION_NEEDED, schemaMissing } from "@/lib/data";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers });

/** Push one review, upserted on id so a retry never duplicates it. */
export async function POST(request: Request) {
  let session;
  try {
    session = await journal();
  } catch {
    return fail(401, "Sign in required.");
  }
  const parsed = reviewRow.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail(400, parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const res = await session.db.from("reviews").upsert(parsed.data, { onConflict: "id" });
  if (!res.error) return Response.json({ ok: true }, { headers });
  if (schemaMissing(res.error)) return fail(503, MIGRATION_NEEDED);
  if (res.error.code === "23505")
    return fail(400, "Another device already wrote a review for this period. Reload to see it.");
  if (res.error.code?.startsWith("23") || res.error.code === "42501")
    return fail(400, "This review could not be saved: " + res.error.message);
  return fail(503, "The server could not save this review. It will retry.");
}
