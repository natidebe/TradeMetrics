// Automated database check (Phase 5): runs the real migrations on PostgreSQL
// (PGlite, compiled to WebAssembly) with Supabase stand-ins, then the SQL
// acceptance checks. Each check raises an exception on failure.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";

const sql = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const MIGRATIONS = ["migrations/0001_init.sql", "migrations/0002_import.sql", "migrations/0003_discipline.sql"];
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
let db: PGlite;

/** Runs SQL as a signed-in user (role authenticated, auth.uid() = user). */
async function as<T>(user: string, query: string) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
    return (await tx.query<T>(query)).rows;
  });
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(sql("tests/supabase-stub.sql"));
  // Every migration must be safe to run twice.
  for (const m of [...MIGRATIONS, ...MIGRATIONS]) await db.exec(sql(m));
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@example.com'), ('${B}', 'b@example.com')`);
}, 120_000);

describe("database security and checks", () => {
  it("seeds each new user's profile and default labels", async () => {
    const rows = await as<{ n: number }>(A, "select count(*)::int as n from public.setups");
    expect(rows[0].n).toBe(13);
  });

  it("passes the Phase 1 import and two-user isolation check", async () => {
    await expect(db.exec(sql("tests/phase1.sql"))).resolves.toBeDefined();
  });

  it("passes the Phase 2 dashboard_kpis cross-check", async () => {
    await expect(db.exec(sql("tests/phase2.sql"))).resolves.toBeDefined();
  });

  it("passes the Phase 4 reviews, tags and checklist isolation check", async () => {
    await expect(db.exec(sql("tests/phase4.sql"))).resolves.toBeDefined();
  });

  it("a second user sees none of the first user's rows in any table", async () => {
    await as(A, `insert into public.trades (trade_date, symbol, direction, result_pct) values ('2026-08-03', 'RLS', 'long', 1)`);
    await as(A, `insert into public.reviews (period, period_start) values ('month', '2026-08-01')`);
    for (const table of ["profiles", "accounts", "sessions", "setups", "emotions", "checklist_items", "trades", "reviews"]) {
      const own = await as<{ n: number }>(B, `select count(*)::int as n from public.${table} where user_id = '${A}'`);
      expect(own[0].n, table).toBe(0);
    }
    const mine = await as<{ n: number }>(A, "select count(*)::int as n from public.trades where symbol = 'RLS'");
    expect(mine[0].n).toBe(1);
  });

  it("refuses to attach a trade to another user's label", async () => {
    const [setup] = await as<{ id: string }>(A, "select id from public.setups limit 1");
    await expect(
      as(B, `insert into public.trades (trade_date, symbol, direction, result_pct, setup_id) values ('2026-08-03', 'X', 'long', 0, '${setup.id}')`),
    ).rejects.toThrow(/foreign key/);
  });

  it("refuses rows written for another user", async () => {
    await expect(
      as(B, `insert into public.trades (user_id, trade_date, symbol, direction, result_pct) values ('${A}', '2026-08-03', 'X', 'long', 0)`),
    ).rejects.toThrow(/row-level security/);
  });

  it("gives the anon role no table access, only ping()", async () => {
    const anon = (q: string) =>
      db.transaction(async (tx) => {
        await tx.exec("set local role anon");
        return (await tx.query<{ n: number }>(q)).rows;
      });
    for (const table of ["trades", "profiles", "reviews", "checklist_items"])
      await expect(anon(`select count(*) from public.${table}`), table).rejects.toThrow(/permission denied/);
    await expect(anon("select public.dashboard_kpis()")).rejects.toThrow(/permission denied/);
    expect(await anon("select public.ping() as n")).toEqual([{ n: 1 }]);
  });
});
