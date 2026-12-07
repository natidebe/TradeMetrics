import { describe, it, expect } from "vitest";
import { parseRows, dedupeKey } from "./excel";
import { tradeFromForm } from "./schemas";
import { outcome } from "../core/calc";
const header = ["Date", "Symbol", "Direction", "R (%)", "Setup"];
const sample = [
  ["2026-07-27", "GBPJPY", "long", 0.006],
  ["2026-07-29", "AUDUSD", "short", -0.007],
  ["2026-07-30", "EURUSD", "long", 0.003],
  ["2026-08-03", "EURUSD", "long", 0.008],
  ["2026-08-04", "GBPUSD", "short", -0.005],
  ["2026-08-05", "USDJPY", "long", 0.001],
  ["2026-08-06", "XAUUSD", "short", 0.014],
  ["2026-08-10", "EURUSD", "short", 0.005],
  ["2026-08-11", "NAS100", "long", -0.011],
  ["2026-08-12", "GBPJPY", "long", 0.004],
  ["2026-08-13", "XAUUSD", "short", -0.003],
];
describe("workbook import", () => {
  it("reads the fixture in account percent points", () => {
    const { valid, errors } = parseRows([["Journal"], header, ...sample, []]);
    expect(errors).toEqual([]);
    expect(valid).toHaveLength(11);
    expect(
      valid.reduce((sum, r) => sum + Math.round(r.result_pct * 1000), 0),
    ).toBe(1500);
    expect(valid[0].result_pct).toBe(0.6);
  });
  it("identifies duplicates independently of labels and preserves distinct trades", () => {
    const { valid } = parseRows([
      header,
      [...sample[0], "BOS"],
      [...sample[0], "FVG"],
      [sample[0][0], "EURUSD", "long", 0.006],
      [sample[0][0], "GBPJPY", "short", 0.006],
      [sample[0][0], "GBPJPY", "long", 0.007],
      ["2026-08-01", "GBPJPY", "long", 0.006],
    ]);
    expect(new Set(valid.map(dedupeKey)).size).toBe(5);
  });
  it("preserves UTC dates, normalizes text and reports incomplete source rows", () => {
    const { valid, errors } = parseRows([
      header,
      [new Date("2026-08-03T00:00:00Z"), " eurusd ", " Long ", 0.00123456],
      [],
      ["2026-08-04", "USDJPY", "long", null],
    ]);
    expect(valid[0]).toMatchObject({
      trade_date: "2026-08-03",
      symbol: "EURUSD",
      direction: "long",
      result_pct: 0.123,
    });
    expect(errors[0]).toContain("Row 4");
  });
  it("reads Buy and Sell as long and short", () => {
    const { valid, errors } = parseRows([
      header,
      ["2026-08-03", "EURUSD", "Buy", 0.008],
      ["2026-08-04", "GBPUSD", " SELL ", -0.005],
      ["2026-08-05", "USDJPY", "sideways", 0.001],
    ]);
    expect(valid.map((r) => r.direction)).toEqual(["long", "short"]);
    expect(errors).toEqual(["Row 4: check direction."]);
  });
  it("flags rows that repeat an earlier row in the file", () => {
    const { valid, repeats } = parseRows([
      header,
      sample[0],
      sample[1],
      [...sample[0], "FVG"],
    ]);
    expect(valid).toHaveLength(3);
    expect(repeats).toHaveLength(1);
    expect(repeats[0]).toContain("Row 4 matches row 2");
  });
  it("requires identifying columns", () =>
    expect(() => parseRows([["Date", "Symbol"]])).toThrow("Direction"));
});
describe("trade entry", () => {
  function form(pct: string) {
    const f = new FormData();
    for (const [k, v] of Object.entries({
      trade_date: "2026-08-03",
      symbol: " eurusd ",
      direction: "long",
      result_pct: pct,
    }))
      f.set(k, v);
    return f;
  }
  it.each(["", " ", "0.1234", "-101", "1001", "Infinity"])(
    "rejects invalid result %s",
    (v) => expect(() => tradeFromForm(form(v))).toThrow(),
  );
  it("accepts zero and normalizes symbols", () =>
    expect(tradeFromForm(form("0"))).toMatchObject({
      result_pct: 0,
      symbol: "EURUSD",
      plan_followed: null,
    }));
  it("uses strict thresholds with integer precision", () => {
    expect(outcome(0.1 + 0.1)).toBe("Breakeven");
    expect(outcome(-0.2)).toBe("Breakeven");
    expect(outcome(0.201)).toBe("Win");
    expect(outcome(-0.201)).toBe("Loss");
  });
});
