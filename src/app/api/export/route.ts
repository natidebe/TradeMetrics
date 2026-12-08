import { journal } from "@/lib/supabase/server";
import { checked } from "@/lib/data";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const { db } = await journal();
    const tables = [
      "profiles",
      "accounts",
      "sessions",
      "setups",
      "emotions",
      "checklist_items",
      "trades",
      "reviews",
    ];
    const entries = await Promise.all(
      tables.map(async (table) => {
        const records: unknown[] = [];
        for (let offset = 0; ; offset += 500) {
          let query = db.from(table).select("*");
          if (table === "trades") query = query.is("deleted_at", null);
          const page = checked(
            await query
              .order(table === "profiles" ? "user_id" : "id")
              .range(offset, offset + 499),
          );
          records.push(...page);
          if (page.length < 500) return [table, records] as const;
        }
      }),
    );
    return Response.json(Object.fromEntries(entries), {
      headers: {
        "Content-Disposition": 'attachment; filename="trademetrics.json"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return Response.json(
      { error: "Export failed. Check your session and try again." },
      { status: 503 },
    );
  }
}
