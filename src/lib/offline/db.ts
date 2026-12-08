import Dexie, { type Table } from "dexie";
import type { Direction } from "@/core/types";

export type SyncState = "synced" | "pending" | "failed";
export type Slot = "before" | "after";
export type LookupKind = "sessions" | "setups" | "emotions" | "checklist";

/** A trade as stored on the device. Mirrors public.trades plus sync fields. */
export type LocalTrade = {
  id: string;
  trade_date: string;
  trade_time: string | null;
  symbol: string;
  direction: Direction;
  result_pct: number;
  session_id: string | null;
  setup_id: string | null;
  emotion_id: string | null;
  plan_followed: boolean | null;
  note: string | null;
  /** Missing on rows saved before Phase 4; read with `?? []`. */
  tags?: string[];
  before_path: string | null;
  after_path: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync: SyncState;
  /** Bumped on every local write, so a push never marks a newer edit as synced. */
  rev: number;
  error?: string;
};

export type LocalLookup = {
  id: string;
  kind: LookupKind;
  name: string;
  sort_order: number;
  archived_at: string | null;
};

export type ReviewAction = { text: string; done: boolean };
/** A weekly or monthly review as stored on the device. */
export type LocalReview = {
  id: string;
  period: "week" | "month";
  period_start: string;
  reflection: string;
  actions: ReviewAction[];
  updated_at: string;
  sync: SyncState;
  rev: number;
  error?: string;
};

export type OutboxOp = {
  seq?: number;
  kind: "trade" | "image" | "review";
  /** The trade's id, or the review's id for a review operation. */
  tradeId: string;
  slot?: Slot;
  attempts: number;
  nextAt: number;
  failed?: boolean;
  error?: string;
};

export type LocalBlob = { key: string; tradeId: string; slot: Slot; blob: Blob };
export type Meta = { key: string; value: unknown };

export class JournalDb extends Dexie {
  trades!: Table<LocalTrade, string>;
  outbox!: Table<OutboxOp, number>;
  blobs!: Table<LocalBlob, string>;
  lookups!: Table<LocalLookup, string>;
  reviews!: Table<LocalReview, string>;
  meta!: Table<Meta, string>;
  constructor(name = "trademetrics") {
    super(name);
    this.version(1).stores({
      trades: "id, trade_date, sync",
      outbox: "++seq, tradeId",
      blobs: "key, tradeId",
      lookups: "id, kind",
      meta: "key",
    });
    this.version(2).stores({ reviews: "id, [period+period_start]" });
  }
}

let shared: JournalDb | undefined;
/** The device database, created on first use in the browser. */
export function db() {
  shared ??= new JournalDb();
  return shared;
}

export async function getMeta<T>(store: JournalDb, key: string): Promise<T | undefined> {
  return (await store.meta.get(key))?.value as T | undefined;
}
export function setMeta(store: JournalDb, key: string, value: unknown) {
  return store.meta.put({ key, value });
}

/** Removes every local row: used on sign-out and when another user signs in. */
export async function clearLocal(store: JournalDb) {
  await store.transaction("rw", [store.trades, store.outbox, store.blobs, store.lookups, store.reviews, store.meta], () =>
    Promise.all([
      store.reviews.clear(),
      store.trades.clear(),
      store.outbox.clear(),
      store.blobs.clear(),
      store.lookups.clear(),
      store.meta.clear(),
    ]),
  );
}
