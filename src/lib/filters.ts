import { outcome, sortTrades, weekday } from "@/core/calc";
import type { Trade } from "@/core/types";
import { NONE, type Filters } from "./schemas";

function label(value: string | undefined, actual: string | null) {
  return value === undefined || (value === NONE ? actual === null : actual === value);
}

/** Trades matching every filter, newest first. Uses the engine's outcome and weekday rules. */
export function filterTrades(trades: Trade[], f: Partial<Filters>, threshold: number) {
  const symbol = f.symbol?.toUpperCase() ?? "";
  return sortTrades(
    trades.filter(
      (t) =>
        (!symbol || t.symbol.includes(symbol)) &&
        (!f.from || t.date >= f.from) &&
        (!f.to || t.date <= f.to) &&
        label(f.session, t.session) &&
        label(f.setup, t.setup) &&
        label(f.emotion, t.emotion) &&
        (!f.direction || t.direction === f.direction) &&
        (!f.result || outcome(t.pct, threshold) === f.result) &&
        (!f.weekday || weekday(t.date) === f.weekday) &&
        (!f.tag || (f.tag === NONE ? t.tags.length === 0 : t.tags.includes(f.tag))) &&
        (!f.plan || (f.plan === NONE ? t.plan === null : t.plan === (f.plan === "yes"))),
    ),
  ).reverse();
}
