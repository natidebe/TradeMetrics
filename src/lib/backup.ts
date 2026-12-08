// ZIP backup (Phase 4): trademetrics.json, trades.csv and screenshots/<trade>/<slot>.<ext>.
// Pure functions; the Settings and Import screens do the I/O.
import { z } from "zod";
import type { Trade } from "@/core/types";
import type { LocalLookup, LocalReview, LocalTrade, LookupKind, Slot } from "./offline/db";
import { checklistItem, date, direction, label, result, reviewRow, symbol, tags, tilt } from "./schemas";
import { unzip, zip, type ZipEntry } from "./zip";

export const BACKUP_JSON = "trademetrics.json";
const kindName = z.enum(["sessions", "setups", "emotions", "checklist"]);

export const backupSchema = z.object({
  format: z.literal("trademetrics-backup"),
  version: z.literal(1),
  exportedAt: z.string(),
  settings: z.object({ threshold: z.number().min(0).max(100), tilt }),
  labels: z.array(
    z.object({
      kind: kindName,
      name: z.union([label, checklistItem]),
      sort_order: z.number().int(),
      archived: z.boolean(),
    }),
  ),
  trades: z.array(
    z.object({
      id: z.uuid(),
      trade_date: date,
      trade_time: z.string().max(15).nullable(),
      symbol,
      direction,
      result_pct: result,
      session: label.nullable(),
      setup: label.nullable(),
      emotion: label.nullable(),
      plan_followed: z.boolean().nullable(),
      note: z.string().max(4000).nullable(),
      tags,
      created_at: z.string(),
      /** Paths inside the ZIP, or null. */
      before: z.string().nullable(),
      after: z.string().nullable(),
    }),
  ),
  reviews: z.array(reviewRow.omit({ id: true })),
});
export type Backup = z.infer<typeof backupSchema>;
export type BackupTrade = Backup["trades"][number];

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
/** Where a screenshot lives inside the ZIP. */
export function imagePath(tradeId: string, slot: Slot, type: string) {
  return `screenshots/${tradeId}/${slot}.${EXT[type] ?? "webp"}`;
}

/**
 * The backup document. Deleted trades are left out; archived labels are kept so
 * old trades keep their names. `images` maps "<tradeId>:<slot>" to the blob type
 * of each screenshot that will be written.
 */
export function buildBackup(input: {
  rows: LocalTrade[];
  lookups: LocalLookup[];
  reviews: LocalReview[];
  threshold: number;
  tilt: { lossStreak: number; dailyTrades: number };
  images: Map<string, string>;
  exportedAt: string;
}): Backup {
  const names = new Map(input.lookups.map((l) => [l.id, l.name]));
  const name = (id: string | null) => (id ? (names.get(id) ?? null) : null);
  const shot = (id: string, slot: Slot) => {
    const type = input.images.get(`${id}:${slot}`);
    return type ? imagePath(id, slot, type) : null;
  };
  return {
    format: "trademetrics-backup",
    version: 1,
    exportedAt: input.exportedAt,
    settings: { threshold: input.threshold, tilt: input.tilt },
    labels: input.lookups.map((l) => ({
      kind: l.kind,
      name: l.name,
      sort_order: l.sort_order,
      archived: l.archived_at !== null,
    })),
    trades: input.rows
      .filter((r) => r.deleted_at === null)
      .sort((a, b) => a.trade_date.localeCompare(b.trade_date) || a.created_at.localeCompare(b.created_at))
      .map((r) => ({
        id: r.id,
        trade_date: r.trade_date,
        trade_time: r.trade_time,
        symbol: r.symbol,
        direction: r.direction,
        result_pct: r.result_pct,
        session: name(r.session_id),
        setup: name(r.setup_id),
        emotion: name(r.emotion_id),
        plan_followed: r.plan_followed,
        note: r.note,
        tags: r.tags ?? [],
        created_at: r.created_at,
        before: shot(r.id, "before"),
        after: shot(r.id, "after"),
      })),
    reviews: input.reviews.map(({ period, period_start, reflection, actions }) => ({
      period,
      period_start,
      reflection,
      actions,
    })),
  };
}

function cell(value: string | number | boolean | null) {
  const text = value === null ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
/** One row per trade, raw facts only, for spreadsheets. */
export function toCsv(backup: Backup) {
  const head = ["date", "symbol", "direction", "result_pct", "session", "setup", "emotion", "plan_followed", "tags", "note"];
  const lines = backup.trades.map((t) =>
    [t.trade_date, t.symbol, t.direction, t.result_pct, t.session, t.setup, t.emotion, t.plan_followed, t.tags.join(";"), t.note]
      .map(cell)
      .join(","),
  );
  return [head.join(","), ...lines].join("\r\n") + "\r\n";
}

const encode = (s: string) => new TextEncoder().encode(s);
export function writeBackupZip(backup: Backup, images: Map<string, Uint8Array>) {
  const entries: ZipEntry[] = [
    { name: BACKUP_JSON, data: encode(JSON.stringify(backup, null, 2)) },
    { name: "trades.csv", data: encode(toCsv(backup)) },
    ...[...images].map(([name, data]) => ({ name, data })),
  ];
  return zip(entries);
}

export async function readBackupZip(bytes: Uint8Array) {
  const files = await unzip(bytes);
  const json = files.find((f) => f.name === BACKUP_JSON);
  if (!json) throw new Error("This ZIP is not a TradeMetrics backup: trademetrics.json is missing.");
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(json.data));
  } catch {
    throw new Error("trademetrics.json in this ZIP is not valid JSON.");
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success)
    throw new Error(
      "This backup could not be read: " +
        parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join(".")} ${i.message}`)
          .join("; "),
    );
  const images = new Map(files.filter((f) => f.name.startsWith("screenshots/")).map((f) => [f.name, f.data]));
  return { backup: parsed.data, images };
}

/** The backup's trades in the engine's shape, for checks and previews. */
export function backupTrades(backup: Backup): Trade[] {
  return backup.trades.map((t) => ({
    id: t.id,
    date: t.trade_date,
    time: t.trade_time,
    created: t.created_at,
    symbol: t.symbol,
    direction: t.direction,
    pct: t.result_pct,
    session: t.session,
    setup: t.setup,
    emotion: t.emotion,
    plan: t.plan_followed,
    tags: t.tags,
  }));
}

/** Image type from a ZIP path's extension. */
export function imageType(path: string) {
  return path.endsWith(".png") ? "image/png" : path.endsWith(".jpg") ? "image/jpeg" : "image/webp";
}

export type LabelIds = Record<LookupKind, Record<string, string>>;
