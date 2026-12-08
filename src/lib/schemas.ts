import { z } from "zod";
export const id = z.uuid();
export const date = z.iso.date();
export const symbol = z.string().trim().toUpperCase().min(1).max(20);
export const direction = z.enum(["long", "short"]);
export const result = z
  .number()
  .min(-100)
  .max(1000)
  .refine(
    (n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-8,
    "Use at most three decimal places.",
  );
export const label = z.string().trim().min(1).max(40);
export const kind = z.enum(["sessions", "setups", "emotions", "checklist"]);
export type Kind = z.infer<typeof kind>;
/** Checklist items are sentences, so they may be longer than labels. */
export const checklistItem = z.string().trim().min(1).max(120);
export const tag = z.string().trim().min(1).max(30);
export const tags = z
  .array(tag)
  .max(20)
  .transform((list) => [...new Set(list)]);
export const tilt = z.object({
  lossStreak: z.number().int().min(0).max(20),
  dailyTrades: z.number().int().min(0).max(50),
});
export const tradeInput = z.object({
  trade_date: date,
  symbol,
  direction,
  result_pct: result,
  session_id: id.nullable(),
  setup_id: id.nullable(),
  emotion_id: id.nullable(),
  plan_followed: z.boolean().nullable(),
  note: z.string().max(4000).nullable(),
  tags: tags.default([]),
});
export const importRow = tradeInput
  .pick({
    trade_date: true,
    symbol: true,
    direction: true,
    result_pct: true,
    note: true,
  })
  .extend({
    session: label.nullable(),
    setup: label.nullable(),
    emotion: label.nullable(),
  });
export type ImportRow = z.infer<typeof importRow>;
export const lookup = z.object({
  id,
  name: label,
  sort_order: z.number(),
  archived_at: z.string().nullable(),
});
export type Lookup = z.infer<typeof lookup>;
export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export type Reply = { error?: string; message?: string; deleted?: boolean };
export function message(error: unknown) {
  if (error instanceof z.ZodError)
    return error.issues
      .map((i) => i.path.join(".") + " " + i.message)
      .join(". ");
  return error instanceof Error
    ? error.message
    : "The request failed. Try again.";
}
/** Value used in filter URLs for "label not set". */
export const NONE = "(none)";
const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);
export const filtersSchema = z.object({
  symbol: z.string().trim().toUpperCase().max(20).catch(""),
  from: optional(date),
  to: optional(date),
  session: optional(label),
  setup: optional(label),
  emotion: optional(label),
  direction: optional(direction),
  result: optional(z.enum(["win", "loss", "breakeven"])),
  plan: optional(z.enum(["yes", "no", NONE])),
  weekday: optional(z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])),
  tag: optional(tag),
  page: z.coerce.number().int().min(1).max(1000000).catch(1),
});
export type Filters = z.infer<typeof filtersSchema>;
type Search = Record<string, string | string[] | undefined>;
/** Parses URL search params; invalid values are dropped, never thrown. */
export function parseFilters(search: Search): Filters {
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(search)) {
    const first = Array.isArray(v) ? v[0] : v;
    if (first !== undefined && first.trim() !== "") flat[k] = first;
  }
  return filtersSchema.parse(flat);
}
/** Link to the trades list with the given filters (page 1 unless given). */
export function tradesHref(filters: Partial<Filters>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters))
    if (v !== undefined && v !== "" && !(k === "page" && v === 1)) params.set(k, String(v));
  const query = params.toString();
  return "/trades" + (query ? "?" + query : "");
}
// ---- Sync (Phase 3): shapes exchanged between the device and /api/sync ----
const timestamp = z.string().min(10).max(40);
/** A trade as the device pushes it. Screenshot paths are set only by the upload route. */
export const pushRow = tradeInput.extend({
  id,
  trade_time: z.string().max(15).nullable(),
  created_at: timestamp,
  deleted_at: timestamp.nullable(),
});
export type PushRow = z.infer<typeof pushRow>;
export const serverTrade = pushRow.extend({
  symbol: z.string(),
  before_path: z.string().nullable(),
  after_path: z.string().nullable(),
  updated_at: timestamp,
});
/** A weekly or monthly review as the device pushes it. */
export const reviewRow = z.object({
  id,
  period: z.enum(["week", "month"]),
  period_start: date,
  reflection: z.string().max(8000),
  actions: z.array(z.object({ text: z.string().trim().min(1).max(200), done: z.boolean() })).max(50),
});
export type ReviewRow = z.infer<typeof reviewRow>;
export const serverReview = reviewRow.extend({ updated_at: timestamp });
export const pullResult = z.object({
  user: z.object({ id, email: z.string().nullable() }),
  threshold: z.number(),
  tilt,
  reviews: z.array(serverReview),
  lookups: z.array(
    z.object({
      id,
      kind: kind,
      name: z.string(),
      sort_order: z.number(),
      archived_at: z.string().nullable(),
    }),
  ),
  trades: z.array(serverTrade),
  cursor: z.string().nullable(),
});
export type PullResult = z.infer<typeof pullResult>;
export const slot = z.enum(["before", "after"]);
export const IMAGE_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
