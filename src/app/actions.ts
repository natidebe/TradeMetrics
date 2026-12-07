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
  tradeFromForm,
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
export async function saveTrade(
  key: string | null,
  _: Reply,
  data: FormData,
): Promise<Reply> {
  try {
    const input = tradeFromForm(data);
    const { db } = await journal();
    const query =
      key === null
        ? db.from("trades").insert(input)
        : db
            .from("trades")
            .update(input)
            .eq("id", id.parse(key))
            .is("deleted_at", null);
    checked(await query.select("id").single());
    revalidatePath("/", "layout");
    return { message: "Trade saved." };
  } catch (e) {
    return { error: message(e) };
  }
}
export async function deleteTrade(key: string, undo: boolean): Promise<Reply> {
  try {
    id.parse(key);
    z.boolean().parse(undo);
    const { db } = await journal();
    let query = db
      .from("trades")
      .update({ deleted_at: undo ? null : new Date().toISOString() })
      .eq("id", key);
    query = undo
      ? // The Undo button shows for 10 seconds; allow for a slow network.
        query.gte("deleted_at", new Date(Date.now() - 60000).toISOString())
      : query.is("deleted_at", null);
    checked(await query.select("id").single());
    // Keep the editor mounted during the Undo window. Journal reads are dynamic.
    return {
      message: undo ? "Trade restored." : "Trade deleted.",
      deleted: !undo,
    };
  } catch (e) {
    return { error: message(e) };
  }
}
export async function changeLookup(_: Reply, data: FormData): Promise<Reply> {
  try {
    const table = kind.parse(data.get("kind"));
    const op = z.enum(["add", "archive"]).parse(data.get("op"));
    const { db } = await journal();
    const query =
      op === "add"
        ? db.from(table).insert({ name: label.parse(data.get("name")) })
        : db
            .from(table)
            .update({ archived_at: new Date().toISOString() })
            .eq("id", id.parse(data.get("id")));
    checked(await query.select("id").single());
    revalidatePath("/settings");
    return { message: op === "add" ? "Label added." : "Label archived." };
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
