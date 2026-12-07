import { createBrowserClient } from "@supabase/ssr";
import { credentials } from "./options";
export function browserClient() {
  const { url, key } = credentials();
  return createBrowserClient(url, key);
}
