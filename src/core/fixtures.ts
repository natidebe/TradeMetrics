import type { Direction, Trade } from "./types";

// The 11 trades in the workbook (AGENTS.md Section 4). Results in percent points.
const rows: [string, string, string, string, Direction, string, number][] = [
  ["2026-07-27", "GBPJPY", "London", "BOS", "long", "Confident", 0.6],
  ["2026-07-29", "AUDUSD", "Asian", "IFVG", "short", "FOMO", -0.7],
  ["2026-07-30", "EURUSD", "London", "Order Block", "long", "Calm", 0.3],
  ["2026-08-03", "EURUSD", "London", "FVG", "long", "Focused", 0.8],
  ["2026-08-04", "GBPUSD", "New York", "Liquidity Sweep", "short", "Hesitant", -0.5],
  ["2026-08-05", "USDJPY", "Asian", "5m MSS", "long", "Bored", 0.1],
  ["2026-08-06", "XAUUSD", "London/NY Overlap", "Displacement", "short", "Calm", 1.4],
  ["2026-08-10", "EURUSD", "London", "FVG", "short", "Confident", 0.5],
  ["2026-08-11", "NAS100", "New York", "Breaker Block", "long", "Revenge", -1.1],
  ["2026-08-12", "GBPJPY", "London", "BOS", "long", "Focused", 0.4],
  ["2026-08-13", "XAUUSD", "Asian", "CHoCH", "short", "Overconfident", -0.3],
];

export const workbook: Trade[] = rows.map(
  ([date, symbol, session, setup, direction, emotion, pct], i) => ({
    id: String(i + 1).padStart(2, "0"),
    date,
    time: null,
    created: date + "T12:00:00Z",
    symbol,
    direction,
    pct,
    session,
    setup,
    emotion,
    plan: null,
    tags: [],
  }),
);

export function trade(pct: number, date = "2026-08-03", extra: Partial<Trade> = {}): Trade {
  return {
    id: date + ":" + pct,
    date,
    time: null,
    created: date + "T12:00:00Z",
    symbol: "EURUSD",
    direction: "long",
    pct,
    session: null,
    setup: null,
    emotion: null,
    plan: null,
    tags: [],
    ...extra,
  };
}
