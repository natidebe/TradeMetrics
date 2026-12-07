import { z } from "zod";
import { journal } from "./supabase/server";
import {
  lookup,
  tradeInput,
  id,
  NONE,
  type Filters,
  type Kind,
} from "./schemas";
import type { Trade } from "@/core/types";
export const factsSchema = tradeInput.extend({
  id,
  session_name: z.string().nullable(),
  setup_name: z.string().nullable(),
  emotion_name: z.string().nullable(),
});
export type Fact = z.infer<typeof factsSchema>;
export const kinds: Kind[] = ["sessions", "setups", "emotions"];
export function checked<T>(response: {
  data: T | null;
  error: { message: string } | null;
}) {
  if (response.error) throw new Error(response.error.message);
  if (response.data === null) throw new Error("The record is unavailable.");
  return response.data;
}
export async function lookups() {
  const { db } = await journal();
  const fetch = async (kind: Kind) =>
    lookup
      .array()
      .parse(
        checked(
          await db.from(kind).select("*").order("sort_order").order("name"),
        ),
      );
  const [sessions, setups, emotions] = await Promise.all(kinds.map(fetch));
  return { sessions, setups, emotions };
}
export async function threshold() {
  const { db } = await journal();
  return z
    .object({ win_threshold_pct: z.number() })
    .parse(checked(await db.from("profiles").select("win_threshold_pct").single()))
    .win_threshold_pct;
}

const engineRow = z.object({
  id,
  trade_date: z.string(),
  trade_time: z.string().nullable(),
  created_at: z.string(),
  symbol: z.string(),
  direction: z.enum(["long", "short"]),
  result_pct: z.number(),
  session_name: z.string().nullable(),
  setup_name: z.string().nullable(),
  emotion_name: z.string().nullable(),
  plan_followed: z.boolean().nullable(),
});
/** Every active trade in the shape the calculation engine expects. */
export async function engineTrades(): Promise<Trade[]> {
  const { db } = await journal();
  const trades: Trade[] = [];
  for (let offset = 0; ; offset += 1000) {
    const rows = engineRow.array().parse(
      checked(
        await db
          .from("trade_facts")
          .select(
            "id,trade_date,trade_time,created_at,symbol,direction,result_pct,session_name,setup_name,emotion_name,plan_followed",
          )
          .order("id")
          .range(offset, offset + 999),
      ),
    );
    for (const r of rows)
      trades.push({
        id: r.id,
        date: r.trade_date,
        time: r.trade_time,
        created: r.created_at,
        symbol: r.symbol,
        direction: r.direction,
        pct: r.result_pct,
        session: r.session_name,
        setup: r.setup_name,
        emotion: r.emotion_name,
        plan: r.plan_followed,
      });
    if (rows.length < 1000) return trades;
  }
}

export const PAGE_SIZE = 50;
export async function listTrades(filters: Partial<Filters>, size = PAGE_SIZE) {
  const { db } = await journal();
  const page = filters.page ?? 1;
  let query = db.from("trade_facts").select("*", { count: "exact" });
  if (filters.symbol)
    query = query.ilike(
      "symbol",
      "%" + filters.symbol.replace(/[\\%_]/g, "\\$&") + "%",
    );
  if (filters.from) query = query.gte("trade_date", filters.from);
  if (filters.to) query = query.lte("trade_date", filters.to);
  for (const [key, column] of [
    ["session", "session_name"],
    ["setup", "setup_name"],
    ["emotion", "emotion_name"],
  ] as const) {
    const value = filters[key];
    if (value === NONE) query = query.is(column, null);
    else if (value) query = query.eq(column, value);
  }
  if (filters.direction) query = query.eq("direction", filters.direction);
  if (filters.weekday) query = query.eq("weekday", filters.weekday);
  if (filters.plan === NONE) query = query.is("plan_followed", null);
  else if (filters.plan) query = query.eq("plan_followed", filters.plan === "yes");
  if (filters.result) {
    // Same rule as core/calc outcome(): strictly beyond the threshold.
    const limit = await threshold();
    query =
      filters.result === "win"
        ? query.gt("result_pct", limit)
        : filters.result === "loss"
          ? query.lt("result_pct", -limit)
          : query.gte("result_pct", -limit).lte("result_pct", limit);
  }
  const res = await query
    .order("trade_date", { ascending: false })
    .order("trade_time", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * size, page * size - 1);
  return {
    rows: factsSchema.array().parse(checked(res)),
    total: res.count ?? 0,
  };
}
export async function getTrade(key: string) {
  const { db } = await journal();
  if (!id.safeParse(key).success) return null;
  const res = await db
    .from("trade_facts")
    .select("*")
    .eq("id", key)
    .maybeSingle();
  if (res.error) throw new Error(res.error.message);
  return res.data ? factsSchema.parse(res.data) : null;
}
export async function formOptions() {
  const { db } = await journal();
  // Suggest symbols from the latest 1000 trades so the form stays fast.
  const symbols = async () => {
    const rows = z.array(z.object({ symbol: z.string() })).parse(
      checked(
        await db
          .from("trades")
          .select("symbol")
          .is("deleted_at", null)
          .order("trade_date", { ascending: false })
          .limit(1000),
      ),
    );
    return [...new Set(rows.map((r) => r.symbol))].sort();
  };
  const [lists, past, limit] = await Promise.all([
    lookups(),
    symbols(),
    threshold(),
  ]);
  return { lists, symbols: past, threshold: limit };
}
