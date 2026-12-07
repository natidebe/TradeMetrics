import { cookies } from "next/headers";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookieOptions, credentials } from "./options";
export const serverClient = cache(async function serverClient() {
  const jar = await cookies();
  const { url, key } = credentials();
  return createServerClient(url, key, {
    cookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      setAll(items) {
        try {
          for (const { name, value, options } of items)
            jar.set(name, value, { ...options, httpOnly: true });
        } catch {
          /* Middleware handles cookie refresh for read-only Server Components. */
        }
      },
    },
  });
});
export const journal = cache(async function journal() {
  const db = await serverClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user) throw new Error("Sign in to access your journal.");
  return { db, user };
});
