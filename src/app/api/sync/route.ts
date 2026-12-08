import { z } from "zod";
import { journal } from "@/lib/supabase/server";
import { kinds, MIGRATION_NEEDED, schemaMissing, TABLE } from "@/lib/data";
import { pushRow, serverReview, serverTrade } from "@/lib/schemas";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
const COLUMNS =
  "id,trade_date,trade_time,symbol,direction,result_pct,session_id,setup_id,emotion_id,plan_followed,note,tags,before_path,after_path,created_at,updated_at,deleted_at";

/**
 * Pull: labels, settings, all reviews (few, so no cursor) and every trade
 * changed since ?since=, deletions included.
 */
export async function GET(request: Request) {
  let session;
  try {
    session = await journal();
  } catch {
    return fail(401, "Sign in required.");
  }
  const { db, user } = session;
  const since = z.iso.datetime({ offset: true }).safeParse(new URL(request.url).searchParams.get("since"));
  try {
    const trades: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      let query = db.from("trades").select(COLUMNS);
      // Re-read a minute of overlap so a row committed late is never skipped.
      if (since.success)
        query = query.gte("updated_at", new Date(Date.parse(since.data) - 60_000).toISOString());
      const res = await query.order("updated_at").order("id").range(offset, offset + 999);
      if (res.error) throw res.error;
      trades.push(...res.data);
      if (res.data.length < 1000) break;
    }
    const lookups = (
      await Promise.all(
        kinds.map(async (kind) => {
          const res = await db.from(TABLE[kind]).select("id,name,sort_order,archived_at");
          if (res.error) throw res.error;
          return res.data.map((row) => ({ ...row, kind }));
        }),
      )
    ).flat();
    const profile = await db
      .from("profiles")
      .select("win_threshold_pct,tilt_loss_streak,tilt_daily_trades")
      .single();
    if (profile.error) throw profile.error;
    const reviews = await db.from("reviews").select("id,period,period_start,reflection,actions,updated_at");
    if (reviews.error) throw reviews.error;
    const rows = serverTrade.array().parse(trades);
    return Response.json(
      {
        user: { id: user.id, email: user.email ?? null },
        threshold: profile.data.win_threshold_pct,
        tilt: { lossStreak: profile.data.tilt_loss_streak, dailyTrades: profile.data.tilt_daily_trades },
        reviews: serverReview.array().parse(reviews.data),
        lookups,
        trades: rows,
        cursor: rows.at(-1)?.updated_at ?? (since.success ? since.data : null),
      },
      { headers },
    );
  } catch (e) {
    if (schemaMissing(e)) return fail(503, MIGRATION_NEEDED);
    return fail(503, "Sync is unavailable. Try again shortly.");
  }
}

/** Push: one trade, upserted on id so a retry never duplicates it. */
export async function POST(request: Request) {
  let session;
  try {
    session = await journal();
  } catch {
    return fail(401, "Sign in required.");
  }
  const parsed = pushRow.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return fail(
      400,
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    );
  const res = await session.db.from("trades").upsert(parsed.data, { onConflict: "id" });
  if (!res.error) return Response.json({ ok: true }, { headers });
  if (schemaMissing(res.error)) return fail(503, MIGRATION_NEEDED);
  // 23xxx are constraint violations (bad label reference, check failed):
  // retrying will not help, so report them as invalid.
  if (res.error.code?.startsWith("23") || res.error.code === "42501")
    return fail(400, "This trade could not be saved: " + res.error.message);
  return fail(503, "The server could not save this trade. It will retry.");
}
