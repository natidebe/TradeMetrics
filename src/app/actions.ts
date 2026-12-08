"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { journal, serverClient } from "@/lib/supabase/server";
import { checked, kinds, TABLE } from "@/lib/data";
import { backupSchema, type LabelIds } from "@/lib/backup";
import {
  id,
  label,
  kind,
  checklistItem,
  tilt,
  type Kind,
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
const nameFor = (k: Kind) => (k === "checklist" ? checklistItem : label);
export async function changeLookup(_: Reply, data: FormData): Promise<Reply> {
  try {
    const list = kind.parse(data.get("kind"));
    const table = TABLE[list];
    const name = nameFor(list);
    const op = z.enum(["add", "archive", "restore", "rename"]).parse(data.get("op"));
    const { db } = await journal();
    // New items go to the end of the list.
    const last =
      op === "add"
        ? await db.from(table).select("sort_order").order("sort_order", { ascending: false }).limit(1)
        : null;
    if (last?.error) throw new Error(last.error.message);
    const query =
      op === "add"
        ? db.from(table).insert({ name: name.parse(data.get("name")), sort_order: (last?.data[0]?.sort_order ?? 0) + 1 })
        : db
            .from(table)
            .update(
              op === "rename"
                ? { name: name.parse(data.get("name")) }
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
/** Saves a new order for one label list: each id gets its position. */
export async function reorderLookups(list: unknown, ids: unknown): Promise<Reply> {
  try {
    const table = TABLE[kind.parse(list)];
    const order = id.array().min(1).max(500).parse(ids);
    const { db } = await journal();
    const results = await Promise.all(
      order.map((item, i) => db.from(table).update({ sort_order: i + 1 }).eq("id", item)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { message: "Order saved." };
  } catch (e) {
    return { error: message(e) };
  }
}
export async function saveTilt(_: Reply, data: FormData): Promise<Reply> {
  try {
    const limits = tilt.parse({
      lossStreak: Number(data.get("lossStreak")),
      dailyTrades: Number(data.get("dailyTrades")),
    });
    const { db, user } = await journal();
    checked(
      await db
        .from("profiles")
        .update({ tilt_loss_streak: limits.lossStreak, tilt_daily_trades: limits.dailyTrades })
        .eq("user_id", user.id)
        .select("user_id")
        .single(),
    );
    return { message: "Warnings saved." };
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
/**
 * First step of a ZIP restore: creates labels the journal does not have yet
 * (archived ones stay archived), applies the backup's settings and returns the
 * id of every label by name, so the device can link restored trades.
 */
export async function restoreLabels(
  input: unknown,
): Promise<{ ids?: LabelIds; created?: number; error?: string }> {
  try {
    const { labels, settings } = backupSchema.pick({ labels: true, settings: true }).parse(input);
    const { db, user } = await journal();
    const ids: LabelIds = { sessions: {}, setups: {}, emotions: {}, checklist: {} };
    let created = 0;
    for (const list of kinds) {
      const existing = await db.from(TABLE[list]).select("id,name");
      if (existing.error) throw new Error(existing.error.message);
      for (const row of existing.data) ids[list][row.name] = row.id;
      const missing = labels.filter((l) => l.kind === list && !ids[list][l.name]);
      if (!missing.length) continue;
      const res = await db
        .from(TABLE[list])
        .insert(
          missing.map((l) => ({
            name: l.name,
            sort_order: l.sort_order,
            archived_at: l.archived ? new Date().toISOString() : null,
          })),
        )
        .select("id,name");
      if (res.error) throw new Error(res.error.message);
      for (const row of res.data) ids[list][row.name] = row.id;
      created += res.data.length;
    }
    checked(
      await db
        .from("profiles")
        .update({
          win_threshold_pct: settings.threshold,
          tilt_loss_streak: settings.tilt.lossStreak,
          tilt_daily_trades: settings.tilt.dailyTrades,
        })
        .eq("user_id", user.id)
        .select("user_id")
        .single(),
    );
    return { ids, created };
  } catch (e) {
    return { error: message(e) };
  }
}
