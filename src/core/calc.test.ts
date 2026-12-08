import { describe, expect, it } from "vitest";
import {
  breakdown,
  calendarMonth,
  equity,
  inRange,
  kpis,
  monthsWithTrades,
  outcome,
  periodTotals,
  processOutcome,
  sortTrades,
  weekStart,
} from "./calc";
import { trade, workbook } from "./fixtures";
import type { BreakdownRow, Dimension } from "./types";

const august = inRange(workbook, "2026-08-01", "2026-08-31");
const nets = (rows: BreakdownRow[]) =>
  Object.fromEntries(rows.map((r) => [r.label, [r.net, r.trades]]));
const by = (dim: Dimension) => nets(breakdown(workbook, dim));

describe("kpis on the workbook", () => {
  it("matches the All-time expected values", () => {
    const k = kpis(workbook);
    expect([k.wins, k.losses, k.breakevens, k.trades]).toEqual([6, 4, 1, 11]);
    expect(k.winRate).toBeCloseTo(6 / 11, 10);
    expect(k.dayWinRate).toBeCloseTo(7 / 11, 10);
    expect(k.net).toBe(1.5);
    expect(k.expectancy).toBeCloseTo(1.4 / 11, 10);
    expect(k.profitFactor).toBeCloseTo(4.1 / 2.6, 10);
    expect(k.avgWin).toBeCloseTo(0.66667, 5);
    expect(k.avgLoss).toBeCloseTo(-0.65, 10);
    expect([k.best, k.worst]).toEqual([1.4, -1.1]);
    expect([k.maxWinStreak, k.maxLossStreak]).toEqual([2, 1]);
    expect(k.daysTraded).toBe(11);
    expect(k.maxDrawdown).toBe(1.1);
    expect(k.bestSession).toBe("London/NY Overlap");
  });
  it("matches the August 2026 expected values", () => {
    const k = kpis(august);
    expect(k.trades).toBe(8);
    expect([k.wins, k.losses, k.breakevens]).toEqual([4, 3, 1]);
    expect(k.winRate).toBe(0.5);
    expect(k.dayWinRate).toBe(0.625);
    expect(k.net).toBe(1.3);
    expect(k.expectancy).toBeCloseTo(0.15, 10);
    expect(k.profitFactor).toBeCloseTo(3.2 / 1.9, 10);
    expect(k.avgWin).toBeCloseTo(0.775, 10);
    expect(k.avgLoss).toBeCloseTo(-0.63333, 5);
    expect([k.best, k.worst]).toEqual([1.4, -1.1]);
    expect([k.maxWinStreak, k.maxLossStreak]).toEqual([2, 1]);
    expect(k.daysTraded).toBe(8);
    expect(k.maxDrawdown).toBe(1.1);
    expect(k.bestSession).toBe("London/NY Overlap");
  });
  it("does not depend on input order", () => {
    expect(kpis([...workbook].reverse())).toEqual(kpis(workbook));
  });
});

describe("edge cases", () => {
  it("returns zero counts and null ratios for no trades", () => {
    const k = kpis([]);
    expect(k).toMatchObject({
      trades: 0,
      net: 0,
      winRate: null,
      dayWinRate: null,
      expectancy: null,
      profitFactor: null,
      avgWin: null,
      avgLoss: null,
      payoff: null,
      best: null,
      worst: null,
      maxDrawdown: 0,
      bestSession: null,
    });
  });
  it("treats exactly +/-0.2 as breakeven and float noise as exact", () => {
    expect(outcome(0.2)).toBe("breakeven");
    expect(outcome(-0.2)).toBe("breakeven");
    expect(outcome(0.201)).toBe("win");
    expect(outcome(-0.201)).toBe("loss");
    expect(outcome(0.1 + 0.1)).toBe("breakeven");
    expect(outcome(0.1 + 0.2)).toBe("win");
    expect(outcome(0.5, 0.5)).toBe("breakeven");
  });
  it("sums without float drift", () => {
    const k = kpis([trade(0.1, "2026-08-03"), trade(0.2, "2026-08-04")]);
    expect(k.net).toBe(0.3);
  });
  it("handles all wins: no profit factor, no average loss", () => {
    const k = kpis([trade(1, "2026-08-03"), trade(0.5, "2026-08-04")]);
    expect(k.profitFactor).toBeNull();
    expect(k.avgLoss).toBeNull();
    expect(k.maxWinStreak).toBe(2);
    expect(k.maxDrawdown).toBe(0);
  });
  it("handles all losses: drawdown from the starting 0", () => {
    const k = kpis([trade(-1, "2026-08-03"), trade(-0.5, "2026-08-04")]);
    expect(k.profitFactor).toBe(0);
    expect(k.avgWin).toBeNull();
    expect(k.maxLossStreak).toBe(2);
    expect(k.maxDrawdown).toBe(1.5);
    expect(k.dayWinRate).toBe(0);
  });
  it("handles one trade", () => {
    const k = kpis([trade(0.7)]);
    expect(k).toMatchObject({ trades: 1, wins: 1, winRate: 1, net: 0.7, best: 0.7, worst: 0.7 });
  });
  it("ends streaks on a breakeven trade", () => {
    const k = kpis([
      trade(1, "2026-08-03"),
      trade(0, "2026-08-04"),
      trade(1, "2026-08-05"),
    ]);
    expect(k.maxWinStreak).toBe(1);
  });
  it("breaks best-session ties by more trades", () => {
    const k = kpis([
      trade(1, "2026-08-03", { session: "A" }),
      trade(1, "2026-08-04", { session: "B" }),
      trade(1, "2026-08-05", { session: "B" }),
    ]);
    expect(k.bestSession).toBe("B");
  });
  it("orders by date, then time with nulls first, then created, then id", () => {
    const a = trade(1, "2026-08-03", { id: "a", time: "10:00" });
    const b = trade(1, "2026-08-03", { id: "b", time: null });
    const c = trade(1, "2026-08-03", { id: "c", time: null, created: "2026-08-03T01:00:00Z" });
    const d = trade(1, "2026-08-02", { id: "d" });
    expect(sortTrades([a, b, c, d]).map((t) => t.id)).toEqual(["d", "c", "b", "a"]);
  });
});

describe("equity", () => {
  it("matches the additive curve and drawdown", () => {
    const curve = equity(workbook, "additive");
    expect(curve.map((p) => p.cum)).toEqual([0.6, -0.1, 0.2, 1, 0.5, 0.6, 2, 2.5, 1.4, 1.8, 1.5]);
    expect(curve.map((p) => p.drawdown)).toEqual([0, 0.7, 0.4, 0, 0.5, 0.4, 0, 0, 1.1, 0.7, 1]);
    expect(curve[0]).toMatchObject({ n: 1, date: "2026-07-27", symbol: "GBPJPY", pct: 0.6 });
  });
  // AGENTS.md says "between 1.49 and 1.52", but its own definition,
  // product of (1 + r/100) minus 1, gives 1.48341 for these trades.
  // The definition is kept; the range is reported to the user.
  it("compounds by the product of (1 + r/100), not the sum", () => {
    const last = equity(workbook, "compounded").at(-1)!;
    expect(last.cum).toBeCloseTo(1.48341, 5);
    expect(last.cum).not.toBe(1.5);
  });
  it("measures compounded drawdown as a percent fall from peak equity", () => {
    const pair = [trade(10, "2026-08-03"), trade(-10, "2026-08-04")];
    const curve = equity(pair, "compounded");
    expect(curve[1].cum).toBeCloseTo(-1, 10);
    expect(curve[1].peak).toBeCloseTo(10, 10);
    expect(curve[1].drawdown).toBeCloseTo(10, 10);
    expect(kpis(pair, 0.2, "compounded").maxDrawdown).toBeCloseTo(10, 10);
    expect(kpis(pair).maxDrawdown).toBe(10);
  });
});

describe("period totals and calendar", () => {
  it("totals weeks and months", () => {
    expect(periodTotals(workbook, "week")).toEqual([
      { start: "2026-07-27", trades: 3, wins: 2, net: 0.2 },
      { start: "2026-08-03", trades: 4, wins: 2, net: 1.8 },
      { start: "2026-08-10", trades: 4, wins: 2, net: -0.5 },
    ]);
    expect(periodTotals(workbook, "month").map((m) => [m.start, m.net])).toEqual([
      ["2026-07-01", 0.2],
      ["2026-08-01", 1.3],
    ]);
  });
  it("starts weeks on Monday across month ends", () => {
    expect(weekStart("2026-08-02")).toBe("2026-07-27"); // Sunday
    expect(weekStart("2026-08-03")).toBe("2026-08-03"); // Monday
    expect(weekStart("2026-01-01")).toBe("2025-12-29");
    expect(periodTotals([trade(1, "2026-08-31"), trade(1, "2026-09-06")], "week")).toHaveLength(1);
  });
  it("builds the August 2026 calendar", () => {
    const weeks = calendarMonth(workbook, 2026, 8);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.days.length === 7 && w.days[0].date === w.start)).toBe(true);
    expect(weeks[0].start).toBe("2026-07-27");
    expect(weeks.flatMap((w) => w.days).filter((d) => d.trades > 0)).toHaveLength(8);
    expect(weeks.find((w) => w.start === "2026-08-03")?.net).toBe(1.8);
    expect(weeks.reduce((s, w) => s + Math.round(w.net * 1000), 0)).toBe(1300);
    expect(weeks[0].days[0]).toEqual({ date: "2026-07-27", inMonth: false, trades: 0, net: 0 });
  });
  it("lists months with trades", () => {
    expect(monthsWithTrades(workbook)).toEqual(["2026-07", "2026-08"]);
  });
});

describe("breakdowns", () => {
  it("matches session, emotion, direction and weekday nets", () => {
    expect(by("session")).toEqual({
      London: [2.6, 5],
      "London/NY Overlap": [1.4, 1],
      Asian: [-0.9, 3],
      "New York": [-1.6, 2],
    });
    expect(by("emotion")).toEqual({
      Calm: [1.7, 2],
      Focused: [1.2, 2],
      Confident: [1.1, 2],
      Bored: [0.1, 1],
      Overconfident: [-0.3, 1],
      Hesitant: [-0.5, 1],
      FOMO: [-0.7, 1],
      Revenge: [-1.1, 1],
    });
    expect(by("direction")).toEqual({ Long: [1.1, 6], Short: [0.4, 5] });
    expect(by("weekday")).toEqual({
      Mon: [1.9, 3],
      Tue: [-1.6, 2],
      Wed: [-0.2, 3],
      Thu: [1.4, 3],
    });
  });
  it("orders rows by net, highest first, and fills every column", () => {
    const [london] = breakdown(workbook, "session");
    expect(london).toEqual({
      key: "London",
      label: "London",
      trades: 5,
      wins: 5,
      winRate: 1,
      net: 2.6,
      avg: 0.52,
      grossWin: 2.6,
      grossLoss: 0,
      profitFactor: null,
      best: 0.8,
      worst: 0.3,
    });
  });
  it("buckets missing labels and rates the plan", () => {
    const rows = breakdown(
      [trade(1, "2026-08-03", { plan: true }), trade(-1, "2026-08-04", { plan: false }), trade(0, "2026-08-05")],
      "plan",
    );
    expect(rows.map((r) => [r.key, r.label])).toEqual([
      ["yes", "Followed"],
      [null, "Not rated"],
      ["no", "Not followed"],
    ]);
    expect(breakdown([trade(1)], "setup")[0]).toMatchObject({ key: null, label: "(none)" });
  });
});

describe("tags and process versus outcome (Phase 4)", () => {
  const tagged = [
    trade(1, "2026-08-03", { id: "a", tags: ["A+", "news"], plan: true }),
    trade(-0.5, "2026-08-04", { id: "b", tags: ["news"], plan: false }),
    trade(0.1, "2026-08-05", { id: "c", plan: true }),
    trade(-1, "2026-08-06", { id: "d", plan: null }),
  ];
  it("a trade counts under each of its tags", () => {
    const rows = breakdown(tagged, "tag");
    const by = Object.fromEntries(rows.map((r) => [r.label, [r.trades, r.net]]));
    expect(by).toEqual({ "A+": [1, 1], news: [2, 0.5], "(none)": [2, -0.9] });
    expect(rows.find((r) => r.label === "(none)")?.key).toBeNull();
  });
  it("splits outcomes by plan rating", () => {
    expect(processOutcome(tagged)).toEqual([
      { plan: "yes", trades: 2, wins: 1, losses: 0, breakevens: 1, net: 1.1 },
      { plan: "no", trades: 1, wins: 0, losses: 1, breakevens: 0, net: -0.5 },
      { plan: "unrated", trades: 1, wins: 0, losses: 1, breakevens: 0, net: -1 },
    ]);
    expect(processOutcome([]).every((r) => r.trades === 0 && r.net === 0)).toBe(true);
  });
});
