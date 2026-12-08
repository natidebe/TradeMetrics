import type { Kind } from "./schemas";
export const kinds: Kind[] = ["sessions", "setups", "emotions", "checklist"];
/** The table behind each label list. */
export const TABLE: Record<Kind, string> = {
  sessions: "sessions",
  setups: "setups",
  emotions: "emotions",
  checklist: "checklist_items",
};
export function checked<T>(response: {
  data: T | null;
  error: { message: string } | null;
}) {
  if (response.error) throw new Error(response.error.message);
  if (response.data === null) throw new Error("The record is unavailable.");
  return response.data;
}

/**
 * True when Postgres or PostgREST reports a missing table or column, which
 * means a migration in supabase/migrations has not been run yet.
 */
export function schemaMissing(error: unknown): boolean {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  return ["42703", "42P01", "PGRST204", "PGRST205"].includes(code);
}
export const MIGRATION_NEEDED =
  "The database needs an update: in Supabase, SQL Editor, run supabase/migrations/0003_discipline.sql, then tap Retry.";

