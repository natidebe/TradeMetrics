import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { JournalDb, getMeta } from "./db";
import { attachImage, localDeleteTrade, localSaveReview, localSaveTrade, toEngine } from "./repo";
import { BACKOFF, SyncError, pull, push, type Transport } from "./sync";
import type { PullResult, PushRow, ReviewRow } from "@/lib/schemas";

let n = 0;
const fresh = () => new JournalDb("test-" + n++);
const input = (pct = 0.6) => ({
  trade_date: "2026-08-03",
  symbol: "eurusd",
  direction: "long",
  result_pct: pct,
  session_id: null,
  setup_id: null,
  emotion_id: null,
  plan_followed: null,
  note: null,
});
const USER = "11111111-1111-4111-8111-111111111111";

/** A fake cloud: an upsert table keyed by id, with scripted failures. */
function cloud(failures: (SyncError | null)[] = []) {
  const rows = new Map<string, PushRow & { updated_at: string }>();
  const reviews = new Map<string, ReviewRow & { updated_at: string }>();
  const uploads: string[] = [];
  let user = USER;
  let calls = 0;
  const t: Transport = {
    async push(row) {
      const fail = failures.shift();
      if (fail) throw fail;
      calls++;
      rows.set(row.id, { ...row, updated_at: new Date(2026, 7, 3, 12, 0, calls).toISOString() });
    },
    async pushReview(row) {
      const fail = failures.shift();
      if (fail) throw fail;
      calls++;
      reviews.set(row.id, { ...row, updated_at: new Date(2026, 7, 3, 12, 0, calls).toISOString() });
    },
    async pull(since): Promise<PullResult> {
      const trades = [...rows.values()]
        .filter((r) => !since || r.updated_at >= since)
        .map((r) => ({ ...r, before_path: null, after_path: null }));
      return {
        user: { id: user, email: "me@example.com" },
        threshold: 0.2,
        tilt: { lossStreak: 2, dailyTrades: 3 },
        reviews: [...reviews.values()],
        lookups: [],
        trades,
        cursor: trades.map((r) => r.updated_at).sort().at(-1) ?? since,
      };
    },
    async upload(tradeId, slot) {
      const fail = failures.shift();
      if (fail) throw fail;
      const path = `${user}/${tradeId}/${slot}.webp`;
      uploads.push(path);
      return path;
    },
  };
  return { t, rows, reviews, uploads, switchUser: (id: string) => (user = id) };
}

describe("local writes", () => {
  it("validates and writes the trade and its outbox entry together", async () => {
    const store = fresh();
    const row = await localSaveTrade(store, input(), null);
    expect(row).toMatchObject({ symbol: "EURUSD", sync: "pending", rev: 1, deleted_at: null });
    expect(await store.outbox.count()).toBe(1);
    await expect(localSaveTrade(store, input(5000), null)).rejects.toThrow();
    expect(await store.trades.count()).toBe(1);
  });
  it("keeps one outbox entry per trade across edits", async () => {
    const store = fresh();
    const row = await localSaveTrade(store, input(), null);
    await localSaveTrade(store, input(0.9), row.id);
    await localDeleteTrade(store, row.id, false);
    expect(await store.outbox.count()).toBe(1);
    expect((await store.trades.get(row.id))?.rev).toBe(3);
  });
  it("leaves deleted trades out of the engine's list", async () => {
    const store = fresh();
    const a = await localSaveTrade(store, input(0.6), null);
    await localSaveTrade(store, input(-0.3), null);
    await localDeleteTrade(store, a.id, false);
    expect(toEngine(await store.trades.toArray(), []).map((t) => t.pct)).toEqual([-0.3]);
  });
});

describe("push", () => {
  it("upserts once and marks the trade synced", async () => {
    const store = fresh();
    const { t, rows } = cloud();
    const row = await localSaveTrade(store, input(), null);
    expect(await push(store, t)).toBe("done");
    expect(rows.size).toBe(1);
    expect((await store.trades.get(row.id))?.sync).toBe("synced");
    expect(await store.outbox.count()).toBe(0);
  });
  it("backs off 5 s, 30 s, then 5 min and never duplicates on retry", async () => {
    const store = fresh();
    const offline = () => new SyncError("network", "offline");
    const { t, rows } = cloud([offline(), offline(), offline(), offline()]);
    await localSaveTrade(store, input(), null);
    let now = 1_000_000;
    for (const wait of [...BACKOFF, BACKOFF[2]]) {
      expect(await push(store, t, now)).toBe("retry");
      const [op] = await store.outbox.toArray();
      expect(op.nextAt - now).toBe(wait);
      expect(await push(store, t, now + wait - 1)).toBe("done"); // still waiting
      now += wait;
    }
    expect(await push(store, t, now)).toBe("done");
    expect(await push(store, t, now)).toBe("done");
    expect(rows.size).toBe(1);
  });
  it("repeats a push whose response was lost without duplicating", async () => {
    const store = fresh();
    const { t, rows } = cloud();
    const lost: Transport = {
      ...t,
      async push(row) {
        await t.push(row); // the server stored it...
        throw new SyncError("network", "timeout"); // ...but the reply never came
      },
    };
    const row = await localSaveTrade(store, input(), null);
    expect(await push(store, lost)).toBe("retry");
    expect(await push(store, t, Date.now() + BACKOFF[0])).toBe("done");
    expect(rows.size).toBe(1);
    expect((await store.trades.get(row.id))?.sync).toBe("synced");
  });
  it("keeps an edit made while a push was in flight", async () => {
    const store = fresh();
    const { t, rows } = cloud();
    const row = await localSaveTrade(store, input(0.6), null);
    const racing: Transport = {
      ...t,
      async push(r) {
        await t.push(r);
        await localSaveTrade(store, input(0.9), row.id);
      },
    };
    await push(store, racing);
    expect((await store.trades.get(row.id))?.sync).toBe("pending");
    await push(store, t);
    expect(rows.get(row.id)?.result_pct).toBe(0.9);
    expect((await store.trades.get(row.id))?.sync).toBe("synced");
  });
  it("marks a rejected trade failed with the reason and skips its image", async () => {
    const store = fresh();
    const { t, uploads } = cloud([new SyncError("invalid", "Symbol is too long")]);
    const row = await localSaveTrade(store, input(), null);
    await attachImage(store, row.id, "before", new Blob(["x"]));
    expect(await push(store, t)).toBe("done");
    expect(await store.trades.get(row.id)).toMatchObject({ sync: "failed", error: "Symbol is too long" });
    expect(uploads).toEqual([]);
  });
  it("syncs a soft delete as deleted_at", async () => {
    const store = fresh();
    const { t, rows } = cloud();
    const row = await localSaveTrade(store, input(), null);
    await push(store, t);
    await localDeleteTrade(store, row.id, false, new Date("2026-08-04T10:00:00Z"));
    await push(store, t);
    expect(rows.get(row.id)?.deleted_at).toBe("2026-08-04T10:00:00.000Z");
    await localDeleteTrade(store, row.id, true);
    await push(store, t);
    expect(rows.get(row.id)?.deleted_at).toBeNull();
  });
  it("uploads a screenshot after the trade row and records its path", async () => {
    const store = fresh();
    const { t, uploads } = cloud();
    const row = await localSaveTrade(store, input(), null);
    await attachImage(store, row.id, "after", new Blob(["x"]));
    await push(store, t);
    expect(uploads).toEqual([`${USER}/${row.id}/after.webp`]);
    expect((await store.trades.get(row.id))?.after_path).toBe(uploads[0]);
    expect(await store.blobs.count()).toBe(0);
  });
  it("stops on an ended session", async () => {
    const store = fresh();
    const { t } = cloud([new SyncError("auth", "Sign in")]);
    await localSaveTrade(store, input(), null);
    expect(await push(store, t)).toBe("auth");
    expect(await store.outbox.count()).toBe(1);
  });
});

describe("pull", () => {
  it("restores everything from the cloud into an empty device", async () => {
    const device = fresh();
    const { t } = cloud();
    await localSaveTrade(device, input(0.6), null);
    await localSaveTrade(device, input(-0.3), null);
    await push(device, t);
    const wiped = fresh();
    await pull(wiped, t);
    expect(await wiped.trades.count()).toBe(2);
    expect(await getMeta(wiped, "userId")).toBe(USER);
    expect(await getMeta(wiped, "cursor")).toBeTruthy();
  });
  it("never overwrites a trade with a pending local change", async () => {
    const store = fresh();
    const { t } = cloud();
    const row = await localSaveTrade(store, input(0.6), null);
    await push(store, t);
    await localSaveTrade(store, input(0.9), row.id);
    await pull(store, t);
    expect((await store.trades.get(row.id))?.result_pct).toBe(0.9);
  });
  it("clears the device when a different user signs in", async () => {
    const store = fresh();
    const { t, switchUser } = cloud();
    await localSaveTrade(store, input(), null);
    await push(store, t);
    await pull(store, t);
    switchUser("22222222-2222-4222-8222-222222222222");
    const other = cloud();
    other.switchUser("22222222-2222-4222-8222-222222222222");
    await pull(store, other.t);
    expect(await store.trades.count()).toBe(0);
  });
});

describe("reviews (Phase 4)", () => {
  const week = { period: "week" as const, period_start: "2026-08-03", reflection: "Cut size after two losses.", actions: [{ text: "Stop after 2 losses", done: false }] };
  it("keeps one review per period and syncs it once, even after a failed push", async () => {
    const store = fresh();
    const c = cloud([new SyncError("network", "offline")]);
    const first = await localSaveReview(store, week);
    const second = await localSaveReview(store, { ...week, reflection: "Edited." });
    expect(second.id).toBe(first.id);
    expect(await store.outbox.count()).toBe(1);
    expect(await push(store, c.t, 0)).toBe("retry");
    expect(await push(store, c.t, 10_000)).toBe("done");
    expect(c.reviews.size).toBe(1);
    expect(c.reviews.get(first.id)?.reflection).toBe("Edited.");
    expect((await store.reviews.get(first.id))?.sync).toBe("synced");
  });
  it("restores reviews into an empty device and keeps pending local edits", async () => {
    const store = fresh();
    const c = cloud();
    const saved = await localSaveReview(store, week);
    await push(store, c.t);
    const other = fresh();
    await pull(other, c.t);
    expect((await other.reviews.get(saved.id))?.actions).toEqual(week.actions);
    await localSaveReview(other, { ...week, reflection: "Local, not pushed." });
    await pull(other, c.t);
    expect((await other.reviews.get(saved.id))?.reflection).toBe("Local, not pushed.");
    expect(await getMeta(other, "tilt")).toEqual({ lossStreak: 2, dailyTrades: 3 });
  });
  it("rejects an invalid review before it reaches the outbox", async () => {
    const store = fresh();
    await expect(localSaveReview(store, { ...week, period_start: "not a date" })).rejects.toThrow();
    expect(await store.outbox.count()).toBe(0);
  });
});

describe("tags", () => {
  it("validates, de-duplicates and pushes tags with the trade", async () => {
    const store = fresh();
    const c = cloud();
    const row = await localSaveTrade(store, { ...input(), tags: ["A+", "news", "A+"] }, null);
    expect(row.tags).toEqual(["A+", "news"]);
    await push(store, c.t);
    expect(c.rows.get(row.id)?.tags).toEqual(["A+", "news"]);
    expect(toEngine([row], [])[0].tags).toEqual(["A+", "news"]);
    await expect(localSaveTrade(store, { ...input(), tags: ["x".repeat(31)] }, null)).rejects.toThrow();
  });
});
