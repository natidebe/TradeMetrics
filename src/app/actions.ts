"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { journal, serverClient } from "@/lib/supabase/server";
import { checked } from "@/lib/data";
import {
  id,
  label,
  kind,
  loginSchema,
  importRow,
  message,
  type Reply,
} from "@/lib/schemas";
export async function signIn(_: Reply, data: FormData): Promise<Reply> {
  try {
    const input = loginSchema.parse(Object.fromEntries(data));
    const db = await serverClient();
    const { error } = await db.auth.signInWithPassword(input);
    if (error)
      return {
        error: "Sign-in failed. Check your email and password, then try again.",
      };
  } catch (e) {
    return { error: message(e) };
  }
  redirect("/");
}
export async function signOut(_: Reply): Promise<Reply> {
  try {
    const db = await serverClient();
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) return { error: error.message };
  } catch (e) {
    return { error: message(e) };
  }
  redirect("/login");
}
export async function changeLookup(_: Reply, data: FormData): Promise<Reply> {
  try {
    const table = kind.parse(data.get("kind"));
    const op = z.enum(["add", "archive", "restore", "rename"]).parse(data.get("op"));
    const { db } = await journal();
    const query =
      op === "add"
        ? db.from(table).insert({ name: label.parse(data.get("name")) })
        : db
            .from(table)
            .update(
              op === "rename"
                ? { name: label.parse(data.get("name")) }
                : { archived_at: op === "archive" ? new Date().toISOString() : null },
            )
            .eq("id", id.parse(data.get("id")));
    const res = await query.select("id").single();
    if (res.error?.code === "23505") return { error: "That name is already in the list." };
    checked(res);
    revalidatePath("/settings");
    return {
      message: { add: "Label added.", archive: "Label archived.", restore: "Label restored.", rename: "Label renamed." }[op],
    };
  } catch (e) {
    return { error: message(e) };
  }
}
export async function saveThreshold(_: Reply, data: FormData): Promise<Reply> {
  try {
    const value = z.coerce.number().min(0).max(100).parse(data.get("threshold"));
    const { db, user } = await journal();
    checked(
      await db
        .from("profiles")
        .update({ win_threshold_pct: Math.round(value * 1000) / 1000 })
        .eq("user_id", user.id)
        .select("user_id")
        .single(),
    );
    return { message: "Threshold saved." };
  } catch (e) {
    return { error: message(e) };
  }
}
export async function importTrades(input: unknown): Promise<Reply> {
  try {
    const rows = importRow.array().min(1).parse(input);
    const { db } = await journal();
    const n = z
      .number()
      .parse(checked(await db.rpc("import_workbook", { rows_json: rows })));
    revalidatePath("/", "layout");
    return {
      message: n + " imported. " + (rows.length - n) + " duplicates skipped.",
    };
  } catch (e) {
    return { error: message(e) };
  }
}
