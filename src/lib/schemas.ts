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
export const kind = z.enum(["sessions", "setups", "emotions"]);
export type Kind = z.infer<typeof kind>;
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
export function tradeFromForm(data: FormData) {
  const value = (key: string) => data.get(key) || null;
  const raw = value("result_pct");
  const plan = value("plan_followed");
  return tradeInput.parse({
    ...Object.fromEntries(data),
    result_pct: typeof raw === "string" && raw.trim() ? Number(raw) : NaN,
    session_id: value("session_id"),
    setup_id: value("setup_id"),
    emotion_id: value("emotion_id"),
    plan_followed: plan === "yes" ? true : plan === "no" ? false : plan,
    note: value("note"),
  });
}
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
