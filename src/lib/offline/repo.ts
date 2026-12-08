import { reviewRow, tradeInput } from "@/lib/schemas";
import type { Trade } from "@/core/types";
import type { JournalDb, LocalLookup, LocalReview, LocalTrade, OutboxOp, Slot } from "./db";

/** Adds an outbox operation, reusing a waiting one for the same trade or image. */
export async function enqueue(store: JournalDb, op: Pick<OutboxOp, "kind" | "tradeId" | "slot">) {
  const same = await store.outbox
    .where("tradeId")
    .equals(op.tradeId)
    .filter((o) => o.kind === op.kind && o.slot === op.slot)
    .first();
  if (same) await store.outbox.update(same.seq!, { nextAt: 0, attempts: 0, failed: false, error: undefined });
  else await store.outbox.add({ ...op, attempts: 0, nextAt: 0 });
}

/** Validates, then writes the trade and its outbox entry in one transaction. */
export async function localSaveTrade(
  store: JournalDb,
  input: unknown,
  id: string | null,
  now = new Date(),
): Promise<LocalTrade> {
  const data = tradeInput.parse(input);
  return store.transaction("rw", store.trades, store.outbox, async () => {
    const existing = id ? await store.trades.get(id) : undefined;
    if (id && !existing) throw new Error("This trade is not on this device. Reload and try again.");
    const stamp = now.toISOString();
    const row: LocalTrade = {
      id: existing?.id ?? crypto.randomUUID(),
      trade_time: existing?.trade_time ?? null,
      before_path: existing?.before_path ?? null,
      after_path: existing?.after_path ?? null,
      created_at: existing?.created_at ?? stamp,
      deleted_at: existing?.deleted_at ?? null,
      ...data,
      updated_at: stamp,
      sync: "pending",
      rev: (existing?.rev ?? 0) + 1,
    };
    await store.trades.put(row);
    await enqueue(store, { kind: "trade", tradeId: row.id });
    return row;
  });
}

/** Soft delete (or undo it). The change syncs like any other edit. */
export async function localDeleteTrade(store: JournalDb, id: string, undo: boolean, now = new Date()) {
  await store.transaction("rw", store.trades, store.outbox, async () => {
    const row = await store.trades.get(id);
    if (!row) throw new Error("This trade is not on this device.");
    await store.trades.put({
      ...row,
      deleted_at: undo ? null : now.toISOString(),
      updated_at: now.toISOString(),
      sync: "pending",
      rev: row.rev + 1,
      error: undefined,
    });
    await enqueue(store, { kind: "trade", tradeId: id });
  });
}

/** Keeps a compressed screenshot on the device and queues its upload. */
export async function attachImage(store: JournalDb, tradeId: string, slot: Slot, blob: Blob) {
  await store.transaction("rw", store.blobs, store.outbox, async () => {
    await store.blobs.put({ key: `${tradeId}:${slot}`, tradeId, slot, blob });
    await enqueue(store, { kind: "image", tradeId, slot });
  });
}

/** Active local trades in the calculation engine's shape. */
export function toEngine(rows: LocalTrade[], lookups: LocalLookup[]): Trade[] {
  const names = new Map(lookups.map((l) => [l.id, l.name]));
  const name = (id: string | null) => (id ? (names.get(id) ?? null) : null);
  return rows
    .filter((r) => r.deleted_at === null)
    .map((r) => ({
      id: r.id,
      date: r.trade_date,
      time: r.trade_time,
      created: r.created_at,
      symbol: r.symbol,
      direction: r.direction,
      pct: r.result_pct,
      session: name(r.session_id),
      setup: name(r.setup_id),
      emotion: name(r.emotion_id),
      plan: r.plan_followed,
      tags: r.tags ?? [],
    }));
}

/**
 * Saves a review for one period. A period has at most one review: an existing
 * one (pulled from the cloud or written earlier) is updated in place.
 */
export async function localSaveReview(
  store: JournalDb,
  input: Omit<LocalReview, "id" | "updated_at" | "sync" | "rev" | "error">,
  now = new Date(),
): Promise<LocalReview> {
  return store.transaction("rw", store.reviews, store.outbox, async () => {
    const existing = await store.reviews
      .where("[period+period_start]")
      .equals([input.period, input.period_start])
      .first();
    const data = reviewRow.parse({ ...input, id: existing?.id ?? crypto.randomUUID() });
    const row: LocalReview = {
      ...data,
      updated_at: now.toISOString(),
      sync: "pending",
      rev: (existing?.rev ?? 0) + 1,
    };
    await store.reviews.put(row);
    await enqueue(store, { kind: "review", tradeId: row.id });
    return row;
  });
}
