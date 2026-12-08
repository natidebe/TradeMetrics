import { describe, expect, it } from "vitest";
import { trade, workbook } from "./fixtures";
import { tiltWarnings, tradeWarnings, trailingLosses } from "./warnings";

const rules = (w: { rule: string }[]) => w.map((x) => x.rule);

describe("loss streak rule", () => {
  it("counts losses at the end of the log only", () => {
    expect(trailingLosses(workbook)).toBe(1); // the workbook ends with one loss
    expect(trailingLosses([trade(-1, "2026-08-03"), trade(-0.5, "2026-08-04")])).toBe(2);
    expect(trailingLosses([trade(-1, "2026-08-03"), trade(0.5, "2026-08-04")])).toBe(0);
  });
  it("a breakeven ends the run", () => {
    expect(trailingLosses([trade(-1, "2026-08-03"), trade(0.2, "2026-08-04")])).toBe(0);
  });
  it("warns at the limit, not below it", () => {
    const two = [trade(-1, "2026-08-03"), trade(-0.5, "2026-08-04")];
    expect(rules(tiltWarnings(two, "2026-08-10"))).toEqual(["lossStreak"]);
    expect(rules(tiltWarnings(two.slice(1), "2026-08-10"))).toEqual([]);
  });
  it("uses the win/loss threshold", () => {
    const small = [trade(-0.3, "2026-08-03"), trade(-0.3, "2026-08-04")];
    expect(rules(tiltWarnings(small, "2026-08-10", undefined, 0.2))).toEqual(["lossStreak"]);
    expect(rules(tiltWarnings(small, "2026-08-10", undefined, 0.5))).toEqual([]);
  });
  it("0 turns it off", () => {
    const two = [trade(-1, "2026-08-03"), trade(-0.5, "2026-08-04")];
    expect(tiltWarnings(two, "2026-08-10", { lossStreak: 0, dailyTrades: 0 })).toEqual([]);
  });
});

describe("trades per day rule", () => {
  const day = (n: number) => Array.from({ length: n }, (_, i) => trade(0.5, "2026-08-03", { id: "t" + i }));
  it("warns when the new trade is the third of the day", () => {
    expect(rules(tiltWarnings(day(1), "2026-08-03"))).toEqual([]);
    expect(rules(tiltWarnings(day(2), "2026-08-03"))).toEqual(["dailyTrades"]);
    expect(tiltWarnings(day(2), "2026-08-03")[0].text).toContain("trade 3");
  });
  it("only counts trades on that day", () => {
    expect(rules(tiltWarnings(day(5), "2026-08-04"))).toEqual([]);
  });
  it("follows the user's limit, and 0 turns it off", () => {
    expect(rules(tiltWarnings(day(3), "2026-08-03", { lossStreak: 0, dailyTrades: 5 }))).toEqual([]);
    expect(rules(tiltWarnings(day(4), "2026-08-03", { lossStreak: 0, dailyTrades: 5 }))).toEqual(["dailyTrades"]);
    expect(tiltWarnings(day(9), "2026-08-03", { lossStreak: 0, dailyTrades: 0 })).toEqual([]);
  });
});

describe("trade checks", () => {
  it("flags a future date", () => {
    expect(rules(tradeWarnings({ date: "2026-08-04", pct: 0.5 }, "2026-08-03"))).toEqual(["future"]);
    expect(tradeWarnings({ date: "2026-08-03", pct: 0.5 }, "2026-08-03")).toEqual([]);
  });
  it("flags results of 5% or more either way", () => {
    expect(rules(tradeWarnings({ date: "2026-08-03", pct: 5 }, "2026-08-03"))).toEqual(["large"]);
    expect(rules(tradeWarnings({ date: "2026-08-03", pct: -7.5 }, "2026-08-03"))).toEqual(["large"]);
    expect(tradeWarnings({ date: "2026-08-03", pct: 4.999 }, "2026-08-03")).toEqual([]);
    expect(tradeWarnings({ date: "2026-08-03", pct: null }, "2026-08-03")).toEqual([]);
  });
});
