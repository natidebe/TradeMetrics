import { z } from "zod";
import { journal } from "./supabase/server";
import { lookup, tradeInput, id, type Kind } from "./schemas";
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
export async function listTrades(symbol = "", page = 1, size = 50) {
  const { db } = await journal();
  let query = db.from("trade_facts").select("*", { count: "exact" });
  if (symbol)
    query = query.ilike(
      "symbol",
      "%" + symbol.replace(/[\\%_]/g, "\\$&") + "%",
    );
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
  const symbols = async () => {
    const names = new Set<string>();
    for (let offset = 0; ; offset += 500) {
      const rows = z.array(z.object({ symbol: z.string() })).parse(
        checked(
          await db
            .from("trade_facts")
            .select("symbol")
            .order("id")
            .range(offset, offset + 499),
        ),
      );
      for (const row of rows) names.add(row.symbol);
      if (rows.length < 500) return [...names].sort();
    }
  };
  const [lists, past, profile] = await Promise.all([
    lookups(),
    symbols(),
    db.from("profiles").select("win_threshold_pct").single(),
  ]);
  return {
    lists,
    symbols: past,
    threshold: z
      .object({ win_threshold_pct: z.number() })
      .parse(checked(profile)).win_threshold_pct,
  };
}
