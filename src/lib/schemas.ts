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
