import { describe, expect, it } from "vitest";
import { workbook } from "@/core/fixtures";
import { breakdown } from "@/core/calc";
import { filterTrades } from "./filters";
import { NONE } from "./schemas";

const ids = (f: Parameters<typeof filterTrades>[1]) => filterTrades(workbook, f, 0.2).map((t) => t.id);

describe("filterTrades", () => {
  it("returns everything newest first with no filters", () => {
    expect(ids({})).toEqual(workbook.map((t) => t.id).reverse());
  });
  it("matches the analytics drill-down counts", () => {
    for (const row of breakdown(workbook, "session"))
      expect(ids({ session: row.key ?? NONE })).toHaveLength(row.trades);
    for (const row of breakdown(workbook, "weekday"))
      expect(ids({ weekday: row.key as "Mon" })).toHaveLength(row.trades);
    expect(ids({ plan: NONE })).toHaveLength(11);
    expect(ids({ plan: "yes" })).toHaveLength(0);
  });
  it("combines symbol, dates, direction and result", () => {
    expect(ids({ symbol: "usd" })).toHaveLength(8);
    expect(ids({ from: "2026-08-01", to: "2026-08-31" })).toHaveLength(8);
    expect(ids({ direction: "short", result: "loss" })).toEqual(["11", "05", "02"]);
    expect(ids({ result: "breakeven" })).toEqual(["06"]);
    expect(ids({ from: "2026-08-06", to: "2026-08-06" })).toEqual(["07"]);
  });
});
