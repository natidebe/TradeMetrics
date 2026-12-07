import { journal } from "@/lib/supabase/server";
import { id, IMAGE_MAX_BYTES, IMAGE_TYPES, slot } from "@/lib/schemas";

export const dynamic = "force-dynamic";
const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Upload: stores <user>/<trade>/<slot>.webp (or .jpg) and records the path on the trade. */
export async function POST(request: Request) {
  let session;
  try {
    session = await journal();
  } catch {
    return fail(401, "Sign in required.");
  }
  const form = await request.formData().catch(() => null);
  const tradeId = id.safeParse(form?.get("tradeId"));
  const which = slot.safeParse(form?.get("slot"));
  const file = form?.get("file");
  if (!tradeId.success || !which.success || !(file instanceof Blob))
    return fail(400, "The screenshot upload was incomplete.");
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type))
    return fail(400, "Screenshots must be WebP, JPEG or PNG.");
  if (file.size > IMAGE_MAX_BYTES) return fail(400, "Screenshots must be 5 MB or smaller.");
  const { db, user } = session;
  const ext = file.type === "image/webp" ? "webp" : file.type === "image/png" ? "png" : "jpg";
  const path = `${user.id}/${tradeId.data}/${which.data}.${ext}`;
  const upload = await db.storage
    .from("screenshots")
    .upload(path, file, { upsert: true, contentType: file.type });
  if (upload.error) return fail(503, "The screenshot could not be stored. It will retry.");
  const column = which.data === "before" ? "before_path" : "after_path";
  const update = await db
    .from("trades")
    .update({ [column]: path })
    .eq("id", tradeId.data)
    .select("id");
  // The trade row is pushed first; if it is not there yet, try again later.
  if (update.error || !update.data.length)
    return fail(503, "The trade is not saved yet. The screenshot will retry.");
  return Response.json({ path });
}

/** View: redirects to a signed URL valid for one hour. */
export async function GET(request: Request) {
  let session;
  try {
    session = await journal();
  } catch {
    return fail(401, "Sign in required.");
  }
  const path = new URL(request.url).searchParams.get("path") ?? "";
  if (!path.startsWith(session.user.id + "/") || path.includes("..")) return fail(404, "Not found.");
  const signed = await session.db.storage.from("screenshots").createSignedUrl(path, 3600);
  if (signed.error) return fail(404, "Not found.");
  return Response.redirect(signed.data.signedUrl, 302);
}
