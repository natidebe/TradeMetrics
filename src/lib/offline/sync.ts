// One-way sync: device -> cloud through the outbox, plus a pull of rows changed
// since the stored cursor. Every push is an upsert on id, so retries never duplicate.
import { pullResult, type PullResult, type PushRow, type ReviewRow } from "@/lib/schemas";
import { clearLocal, db, getMeta, setMeta, type JournalDb, type LocalTrade, type Slot } from "./db";

export class SyncError extends Error {
  constructor(
    public kind: "network" | "auth" | "invalid" | "server",
    message: string,
  ) {
    super(message);
  }
}

export type Transport = {
  pull(since: string | null): Promise<PullResult>;
  push(row: PushRow): Promise<void>;
  pushReview(row: ReviewRow): Promise<void>;
  upload(tradeId: string, slot: Slot, blob: Blob): Promise<string>;
};

/** Wait after the 1st, 2nd and 3rd+ failed attempt. */
export const BACKOFF = [5_000, 30_000, 300_000];

function toPushRow(t: LocalTrade): PushRow {
  return {
    id: t.id,
    trade_date: t.trade_date,
    trade_time: t.trade_time,
    symbol: t.symbol,
    direction: t.direction,
    result_pct: t.result_pct,
    session_id: t.session_id,
    setup_id: t.setup_id,
    emotion_id: t.emotion_id,
    plan_followed: t.plan_followed,
    note: t.note,
    tags: t.tags ?? [],
    created_at: t.created_at,
    deleted_at: t.deleted_at,
  };
}

/**
 * Sends waiting outbox operations in order. Returns "done", "retry" (a network
 * or server error; backoff scheduled) or "auth" (the session has ended).
 */
export async function push(store: JournalDb, t: Transport, now = Date.now()) {
  const ops = await store.outbox.orderBy("seq").toArray();
  const blocked = new Set<string>();
  for (const op of ops) {
    const seq = op.seq!;
    if (op.failed || op.nextAt > now || (op.kind === "image" && blocked.has(op.tradeId))) {
      blocked.add(op.tradeId);
      continue;
    }
    try {
      if (op.kind === "review") {
        const review = await store.reviews.get(op.tradeId);
        if (!review) {
          await store.outbox.delete(seq);
          continue;
        }
        const { id, period, period_start, reflection, actions } = review;
        await t.pushReview({ id, period, period_start, reflection, actions });
        await store.transaction("rw", store.reviews, store.outbox, async () => {
          const current = await store.reviews.get(op.tradeId);
          if (current?.rev !== review.rev) return;
          await store.reviews.update(op.tradeId, { sync: "synced", error: undefined });
          await store.outbox.delete(seq);
        });
      } else if (op.kind === "trade") {
        const row = await store.trades.get(op.tradeId);
        if (!row) {
          await store.outbox.delete(seq);
          continue;
        }
        await t.push(toPushRow(row));
        await store.transaction("rw", store.trades, store.outbox, async () => {
          const current = await store.trades.get(op.tradeId);
          // A newer local edit keeps the operation, so it is pushed again.
          if (current?.rev !== row.rev) return;
          await store.trades.update(op.tradeId, { sync: "synced", error: undefined });
          await store.outbox.delete(seq);
        });
      } else {
        const key = `${op.tradeId}:${op.slot}`;
        const image = await store.blobs.get(key);
        if (!image) {
          await store.outbox.delete(seq);
          continue;
        }
        const path = await t.upload(op.tradeId, image.slot, image.blob);
        await store.transaction("rw", store.trades, store.blobs, store.outbox, async () => {
          await store.trades.update(op.tradeId, { [`${image.slot}_path`]: path });
          await store.blobs.delete(key);
          await store.outbox.delete(seq);
        });
      }
    } catch (e) {
      const error = e instanceof SyncError ? e : new SyncError("network", "The connection failed.");
      if (error.kind === "auth") return "auth" as const;
      blocked.add(op.tradeId);
      if (error.kind === "invalid") {
        await store.outbox.update(seq, { failed: true, error: error.message });
        if (op.kind === "trade")
          await store.trades.update(op.tradeId, { sync: "failed", error: error.message });
        if (op.kind === "review")
          await store.reviews.update(op.tradeId, { sync: "failed", error: error.message });
        continue;
      }
      const attempts = op.attempts + 1;
      await store.outbox.update(seq, {
        attempts,
        nextAt: now + BACKOFF[Math.min(attempts, BACKOFF.length) - 1],
        error: error.message,
      });
      return "retry" as const;
    }
  }
  return "done" as const;
}

/**
 * Pulls rows changed since the cursor, deletions included. A trade with a
 * pending or failed local change is never overwritten.
 */
export async function pull(store: JournalDb, t: Transport) {
  let res = await t.pull((await getMeta<string>(store, "cursor")) ?? null);
  const known = await getMeta<string>(store, "userId");
  if (known && known !== res.user.id) {
    await clearLocal(store);
    res = await t.pull(null);
  }
  await store.transaction("rw", [store.trades, store.lookups, store.reviews, store.meta], async () => {
    await store.lookups.clear();
    await store.lookups.bulkPut(res.lookups);
    for (const row of res.trades) {
      const local = await store.trades.get(row.id);
      if (local && local.sync !== "synced") continue;
      await store.trades.put({ ...row, sync: "synced", rev: local?.rev ?? 0 });
    }
    for (const row of res.reviews) {
      const local = await store.reviews.get(row.id);
      if (local && local.sync !== "synced") continue;
      await store.reviews.put({ ...row, sync: "synced", rev: local?.rev ?? 0 });
    }
    await setMeta(store, "userId", res.user.id);
    await setMeta(store, "email", res.user.email);
    await setMeta(store, "threshold", res.threshold);
    await setMeta(store, "tilt", res.tilt);
    if (res.cursor) await setMeta(store, "cursor", res.cursor);
  });
}

/** Lets failed operations run again, then syncs. */
export async function retryFailed(store: JournalDb = db()) {
  await store.transaction("rw", [store.trades, store.reviews, store.outbox], async () => {
    await store.outbox.toCollection().modify({ failed: false, nextAt: 0, attempts: 0, error: undefined });
    await store.trades.where("sync").equals("failed").modify({ sync: "pending", error: undefined });
    await store.reviews.filter((r) => r.sync === "failed").modify({ sync: "pending", error: undefined });
  });
  return syncNow(store);
}

// ---- HTTP transport --------------------------------------------------------
async function request(input: string, init?: RequestInit) {
  let res: Response;
  try {
    res = await fetch(input, { cache: "no-store", ...init });
  } catch {
    throw new SyncError("network", "You are offline.");
  }
  if (res.ok && !res.redirected) return res;
  if (res.status === 401 || res.redirected) throw new SyncError("auth", "Sign in again to sync.");
  const body: unknown = await res.json().catch(() => null);
  const message =
    body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : "The server could not save this change.";
  throw new SyncError(res.status === 400 || res.status === 422 ? "invalid" : "server", message);
}

export const http: Transport = {
  async pull(since) {
    const res = await request("/api/sync" + (since ? "?since=" + encodeURIComponent(since) : ""));
    const parsed = pullResult.safeParse(await res.json());
    if (!parsed.success) throw new SyncError("server", "The server sent data this app cannot read.");
    return parsed.data;
  },
  async push(row) {
    await request("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    });
  },
  async pushReview(row) {
    await request("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    });
  },
  async upload(tradeId, slot, blob) {
    const form = new FormData();
    form.set("tradeId", tradeId);
    form.set("slot", slot);
    form.set("file", blob);
    const res = await request("/api/screenshots", { method: "POST", body: form });
    const body: unknown = await res.json();
    if (!body || typeof body !== "object" || !("path" in body) || typeof body.path !== "string")
      throw new SyncError("server", "The upload response was not understood.");
    return body.path;
  },
};

// ---- Status and scheduling -------------------------------------------------
export type SyncStatus = {
  phase: "idle" | "syncing" | "offline" | "auth" | "error";
  lastSynced: string | null;
  message: string | null;
};
const INITIAL: SyncStatus = { phase: "idle", lastSynced: null, message: null };
let status = INITIAL;
const listeners = new Set<() => void>();
function setStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  listeners.forEach((l) => l());
}
export const syncStatus = {
  get: () => status,
  /** What the server renders, so hydration always matches. */
  initial: () => INITIAL,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

async function scheduleNext(store: JournalDb, t: Transport) {
  clearTimeout(timer);
  const now = Date.now();
  const waits = (await store.outbox.toArray())
    .filter((o) => !o.failed && o.nextAt > now)
    .map((o) => o.nextAt - now);
  if (waits.length) timer = setTimeout(() => void syncNow(store, t), Math.min(...waits));
}

/** Pushes the outbox, then pulls. Concurrent calls share one run. */
export function syncNow(store: JournalDb = db(), t: Transport = http): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      setStatus({ phase: "syncing", message: null });
      try {
        const pushed = await push(store, t);
        if (pushed === "auth") throw new SyncError("auth", "Sign in again to sync.");
        await pull(store, t);
        const stamp = new Date().toISOString();
        await setMeta(store, "lastSynced", stamp);
        setStatus(
          pushed === "retry"
            ? { phase: "offline", message: "Will retry soon." }
            : { phase: "idle", lastSynced: stamp, message: null },
        );
      } catch (e) {
        const error = e instanceof SyncError ? e : new SyncError("server", "Sync failed.");
        setStatus({
          phase: error.kind === "network" ? "offline" : error.kind === "auth" ? "auth" : "error",
          message: error.message,
        });
      }
    } while (again);
  })().finally(() => {
    running = null;
    void scheduleNext(store, t);
  });
  return running;
}

let started = false;
/** Syncs on open, when the connection returns and when the tab becomes visible. */
export async function startAutoSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  const store = db();
  setStatus({ lastSynced: (await getMeta<string>(store, "lastSynced")) ?? null });
  window.addEventListener("online", () => void syncNow());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncNow();
  });
  await syncNow();
}
