// Phase 5 performance check: everything the dashboard and Analytics compute,
// on 5,000 generated trades, well inside the 1 second budget for a screen.
import { describe, expect, it } from "vitest";
import { addDays, breakdown, calendarMonth, equity, kpis, monthsWithTrades, periodTotals, processOutcome, thinEquity } from "./calc";
import { tiltWarnings } from "./warnings";
import { filterTrades } from "@/lib/filters";
import type { Dimension, Trade } from "./types";

/** Deterministic pseudo-random journal (no Math.random, so runs are repeatable). */
export function generated(count: number): Trade[] {
  let seed = 42;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = <T,>(list: T[]) => list[Math.floor(next() * list.length)];
  return Array.from({ length: count }, (_, i) => {
    const date = addDays("2022-01-03", Math.floor(i / 3));
    return {
      id: String(i).padStart(6, "0"),
      date,
      time: null,
      created: date + "T12:00:00Z",
      symbol: pick(["EURUSD", "GBPUSD", "XAUUSD", "NAS100", "USDJPY", "GBPJPY"]),
      direction: next() < 0.5 ? "long" : "short",
      pct: Math.round((next() * 4 - 1.8) * 1000) / 1000,
      session: pick(["Asian", "London", "New York", null]),
      setup: pick(["FVG", "BOS", "Order Block", "CHoCH", null]),
      emotion: pick(["Calm", "FOMO", "Focused", null]),
      plan: pick([true, false, null]),
      tags: next() < 0.3 ? [pick(["A+", "news", "late"])] : [],
    };
  });
}

describe("performance with 5,000 trades", () => {
  const trades = generated(5000);
  it("computes a full dashboard and every Analytics breakdown in well under a second", () => {
    const start = performance.now();
    const months = monthsWithTrades(trades);
    const [y, m] = months.at(-1)!.split("-").map(Number);
    kpis(trades);
    thinEquity(equity(trades, "additive"));
    thinEquity(equity(trades, "compounded"));
    periodTotals(trades, "week");
    periodTotals(trades, "month");
    calendarMonth(trades, y, m);
    for (const dim of ["session", "setup", "emotion", "symbol", "direction", "weekday", "plan", "tag"] as Dimension[])
      breakdown(trades, dim);
    processOutcome(trades);
    tiltWarnings(trades, trades.at(-1)!.date);
    filterTrades(trades, { symbol: "EUR", session: "London" }, 0.2);
    const ms = performance.now() - start;
    expect(kpis(trades).trades).toBe(5000);
    expect(ms).toBeLessThan(500);
  });

  it("thins the equity curve for drawing without losing its extremes", () => {
    const points = equity(trades, "additive");
    const thin = thinEquity(points);
    expect(thin.length).toBeLessThanOrEqual(402);
    expect(thin[0]).toBe(points[0]);
    expect(thin.at(-1)).toBe(points.at(-1));
    const max = (key: "cum" | "drawdown", list: typeof points) => Math.max(...list.map((p) => p[key]));
    expect(max("cum", thin)).toBe(max("cum", points));
    expect(Math.min(...thin.map((p) => p.cum))).toBe(Math.min(...points.map((p) => p.cum)));
    expect(max("drawdown", thin)).toBe(kpis(trades).maxDrawdown);
    expect(thin.map((p) => p.n)).toEqual([...thin.map((p) => p.n)].sort((a, b) => a - b));
    const short = equity(trades.slice(0, 50), "additive");
    expect(thinEquity(short)).toEqual(short);
  });
});
