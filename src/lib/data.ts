import type { Kind } from "./schemas";
export const kinds: Kind[] = ["sessions", "setups", "emotions"];
export function checked<T>(response: {
  data: T | null;
  error: { message: string } | null;
}) {
  if (response.error) throw new Error(response.error.message);
  if (response.data === null) throw new Error("The record is unavailable.");
  return response.data;
}
