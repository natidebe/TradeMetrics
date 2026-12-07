import { createClient } from "@supabase/supabase-js";
import { credentials } from "@/lib/supabase/options";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { url, key } = credentials();
    const { data, error } = await createClient(url, key, {
      auth: { persistSession: false },
    }).rpc("ping");
    if (!error && data === 1) return Response.json({ ok: true });
  } catch {}
  return Response.json({ ok: false }, { status: 503 });
}
