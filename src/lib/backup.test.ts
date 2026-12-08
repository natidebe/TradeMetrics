import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { kpis } from "@/core/calc";
import { workbook } from "@/core/fixtures";
import { JournalDb, type LocalLookup, type LocalTrade, type LookupKind } from "./offline/db";
import { toEngine } from "./offline/repo";
import { restoreBackup } from "./offline/restore";
import { backupTrades, buildBackup, imagePath, readBackupZip, toCsv, writeBackupZip, type LabelIds } from "./backup";
import { zip } from "./zip";

let n = 0;
const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;

/** The 11-trade workbook as a device journal, with labels, tags, a deleted trade and a screenshot. */
function journal() {
  const lookups: LocalLookup[] = [];
  const idFor = (kind: LookupKind, name: string | null) => {
    if (!name) return null;
    let l = lookups.find((x) => x.kind === kind && x.name === name);
    if (!l) lookups.push((l = { id: uuid(500 + lookups.length), kind, name, sort_order: lookups.length, archived_at: null }));
    return l.id;
  };
  const rows: LocalTrade[] = workbook.map((t, i) => ({
    id: uuid(i + 1),
    trade_date: t.date,
    trade_time: null,
    symbol: t.symbol,
    direction: t.direction,
    result_pct: t.pct,
    session_id: idFor("sessions", t.session),
    setup_id: idFor("setups", t.setup),
    emotion_id: idFor("emotions", t.emotion),
    plan_followed: i % 3 === 0 ? true : i % 3 === 1 ? false : null,
    note: i === 0 ? 'Line one\nwith "quotes", and a comma' : null,
    tags: i < 2 ? ["A+"] : [],
    before_path: null,
    after_path: null,
    created_at: t.created,
    updated_at: t.created,
    deleted_at: null,
    sync: "synced",
    rev: 1,
  }));
  rows.push({ ...rows[0], id: uuid(99), result_pct: 9, deleted_at: "2026-08-20T00:00:00Z" });
  lookups.push({ id: uuid(900), kind: "setups", name: "Old setup", sort_order: 99, archived_at: "2026-01-01T00:00:00Z" });
  lookups.push({ id: uuid(901), kind: "checklist", name: "Is the bias clear?", sort_order: 1, archived_at: null });
  return { rows, lookups };
}

async function makeZip() {
  const { rows, lookups } = journal();
  const backup = buildBackup({
    rows,
    lookups,
    reviews: [
      {
        id: uuid(700),
        period: "week",
        period_start: "2026-08-03",
        reflection: "Good week.",
        actions: [{ text: "Keep size", done: true }],
        updated_at: "",
        sync: "synced",
        rev: 1,
      },
    ],
    threshold: 0.2,
    tilt: { lossStreak: 2, dailyTrades: 3 },
    images: new Map([[uuid(1) + ":before", "image/webp"]]),
    exportedAt: "2026-08-20T00:00:00Z",
  });
  const shot = new Uint8Array([1, 2, 3, 4]);
  return { backup, bytes: writeBackupZip(backup, new Map([[imagePath(uuid(1), "before", "image/webp"), shot]])), shot };
}

/** Label ids as a fresh cloud project would assign them on restore. */
function freshIds(backup: Awaited<ReturnType<typeof makeZip>>["backup"]) {
  const ids: LabelIds = { sessions: {}, setups: {}, emotions: {}, checklist: {} };
  backup.labels.forEach((l, i) => (ids[l.kind][l.name] = uuid(2000 + i)));
  return ids;
}

describe("ZIP backup", () => {
  it("leaves out deleted trades and keeps archived labels", async () => {
    const { backup } = await makeZip();
    expect(backup.trades).toHaveLength(11);
    expect(backup.labels.find((l) => l.name === "Old setup")?.archived).toBe(true);
    expect(backup.trades[0].before).toBe(`screenshots/${uuid(1)}/before.webp`);
  });

  it("round-trips through the ZIP with the same KPIs", async () => {
    const { bytes, shot } = await makeZip();
    const { backup, images } = await readBackupZip(bytes);
    const k = kpis(backupTrades(backup));
    expect(k.trades).toBe(11);
    expect(k.net).toBe(1.5);
    expect(k).toEqual(kpis(workbook));
    expect(images.get(`screenshots/${uuid(1)}/before.webp`)).toEqual(shot);
  });

  it("restores into an empty device with the same KPIs, screenshots and reviews, and a second restore adds nothing", async () => {
    const { bytes } = await makeZip();
    const { backup, images } = await readBackupZip(bytes);
    const ids = freshIds(backup);
    const store = new JournalDb("restore-" + n++);
    const first = await restoreBackup(store, backup, images, ids);
    expect(first).toEqual({ trades: 11, skipped: 0, reviews: 1, images: 1 });
    const lookups: LocalLookup[] = backup.labels.map((l) => ({
      id: ids[l.kind][l.name],
      kind: l.kind,
      name: l.name,
      sort_order: l.sort_order,
      archived_at: l.archived ? "x" : null,
    }));
    const restored = toEngine(await store.trades.toArray(), lookups);
    expect(kpis(restored)).toEqual(kpis(workbook));
    expect([...restored].sort((a, b) => a.id.localeCompare(b.id)).map((t) => [t.session, t.setup, t.emotion])).toEqual(
      workbook.map((t) => [t.session, t.setup, t.emotion]),
    );
    expect(await store.blobs.count()).toBe(1);
    expect(await store.outbox.count()).toBe(11 + 1 + 1);
    expect((await store.reviews.toArray())[0].actions).toEqual([{ text: "Keep size", done: true }]);
    expect(await restoreBackup(store, backup, images, ids)).toEqual({ trades: 0, skipped: 11, reviews: 0, images: 0 });
  });

  it("writes a CSV that spreadsheets can read", async () => {
    const { backup } = await makeZip();
    const csv = toCsv(backup).split("\r\n");
    expect(csv[0]).toBe("date,symbol,direction,result_pct,session,setup,emotion,plan_followed,tags,note");
    expect(csv[1]).toBe('2026-07-27,GBPJPY,long,0.6,London,BOS,Confident,true,A+,"Line one\nwith ""quotes"", and a comma"');
    expect(csv).toHaveLength(13); // header, 11 trades, final newline
  });

  it("rejects ZIPs that are not backups", async () => {
    await expect(readBackupZip(zip([{ name: "x.txt", data: new Uint8Array([1]) }]))).rejects.toThrow("not a TradeMetrics backup");
    const bad = zip([{ name: "trademetrics.json", data: new TextEncoder().encode('{"format":"other"}') }]);
    await expect(readBackupZip(bad)).rejects.toThrow("could not be read");
  });
});
