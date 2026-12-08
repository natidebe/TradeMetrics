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
