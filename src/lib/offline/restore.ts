import { imageType, type Backup, type LabelIds } from "@/lib/backup";
import { tradeInput } from "@/lib/schemas";
import type { JournalDb, LocalTrade, Slot } from "./db";
import { enqueue, localSaveReview } from "./repo";

export type RestoreResult = { trades: number; skipped: number; reviews: number; images: number };

const key = (t: { trade_date: string; symbol: string; direction: string; result_pct: number }) =>
  `${t.trade_date}|${t.symbol}|${t.direction}|${t.result_pct}`;

/**
 * Writes a backup into the device journal and queues everything for upload.
 * Trades keep their ids, so restoring twice adds nothing; a trade that matches
 * an existing one on date, symbol, direction and result is skipped too.
 * Reviews are added only for periods that have none. `ids` maps label names
 * to the ids the cloud gave them.
 */
export async function restoreBackup(
  store: JournalDb,
  backup: Backup,
  images: Map<string, Uint8Array>,
  ids: LabelIds,
  now = new Date(),
): Promise<RestoreResult> {
  const out: RestoreResult = { trades: 0, skipped: 0, reviews: 0, images: 0 };
  await store.transaction("rw", [store.trades, store.outbox, store.blobs, store.reviews], async () => {
    const local = await store.trades.toArray();
    const known = new Set(local.map((r) => r.id));
    const keys = new Set(local.filter((r) => r.deleted_at === null).map(key));
    for (const t of backup.trades) {
      if (known.has(t.id) || keys.has(key(t))) {
        out.skipped++;
        continue;
      }
      const data = tradeInput.parse({
        trade_date: t.trade_date,
        symbol: t.symbol,
        direction: t.direction,
        result_pct: t.result_pct,
        session_id: t.session ? (ids.sessions[t.session] ?? null) : null,
        setup_id: t.setup ? (ids.setups[t.setup] ?? null) : null,
        emotion_id: t.emotion ? (ids.emotions[t.emotion] ?? null) : null,
        plan_followed: t.plan_followed,
        note: t.note,
        tags: t.tags,
      });
      const row: LocalTrade = {
        ...data,
        id: t.id,
        trade_time: t.trade_time,
        before_path: null,
        after_path: null,
        created_at: t.created_at,
        updated_at: now.toISOString(),
        deleted_at: null,
        sync: "pending",
        rev: 1,
      };
      await store.trades.put(row);
      await enqueue(store, { kind: "trade", tradeId: row.id });
      known.add(row.id);
      keys.add(key(row));
      out.trades++;
      for (const slot of ["before", "after"] as Slot[]) {
        const path = t[slot];
        const bytes = path ? images.get(path) : undefined;
        if (!path || !bytes) continue;
        await store.blobs.put({
          key: `${row.id}:${slot}`,
          tradeId: row.id,
          slot,
          blob: new Blob([bytes as BlobPart], { type: imageType(path) }),
        });
        await enqueue(store, { kind: "image", tradeId: row.id, slot });
        out.images++;
      }
    }
    for (const r of backup.reviews) {
      const exists = await store.reviews.where("[period+period_start]").equals([r.period, r.period_start]).count();
      if (exists) continue;
      await localSaveReview(store, r, now);
      out.reviews++;
    }
  });
  return out;
}
