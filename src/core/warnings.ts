// Advisory warnings (Phase 4). Pure: the caller passes today's date. Warnings never block saving.
import { DEFAULT_THRESHOLD, outcome, sortTrades } from "./calc";
import type { Trade } from "./types";

export type TiltLimits = {
  /** Warn once this many losses in a row end the log. 0 turns it off. */
  lossStreak: number;
  /** Warn when the trade being logged is this number or later on its day. 0 turns it off. */
  dailyTrades: number;
};
export const DEFAULT_TILT: TiltLimits = { lossStreak: 2, dailyTrades: 3 };
/** A result this size or larger (either sign) is checked with the user. */
export const LARGE_RESULT = 5;

export type Warning = { rule: "lossStreak" | "dailyTrades" | "future" | "large"; text: string };

/** Losses in a row at the end of the log. A win or breakeven ends the run. */
export function trailingLosses(trades: readonly Trade[], threshold = DEFAULT_THRESHOLD) {
  const sorted = sortTrades(trades);
  let n = 0;
  for (let i = sorted.length - 1; i >= 0 && outcome(sorted[i].pct, threshold) === "loss"; i--) n++;
  return n;
}

/**
 * Tilt warnings before logging a trade on `date`. `trades` is the log without
 * the trade being written (so editing a trade does not count it twice).
 */
export function tiltWarnings(
  trades: readonly Trade[],
  date: string,
  limits: TiltLimits = DEFAULT_TILT,
  threshold = DEFAULT_THRESHOLD,
): Warning[] {
  const out: Warning[] = [];
  const losses = trailingLosses(trades, threshold);
  if (limits.lossStreak > 0 && losses >= limits.lossStreak)
    out.push({
      rule: "lossStreak",
      text: `${losses} losses in a row. Consider a break before the next trade.`,
    });
  const number = trades.filter((t) => t.date === date).length + 1;
  if (limits.dailyTrades > 0 && number >= limits.dailyTrades)
    out.push({
      rule: "dailyTrades",
      text: `This is trade ${number} on ${date}. Your warning starts at trade ${limits.dailyTrades}.`,
    });
  return out;
}

/** Checks on the trade being entered: a future date or an unusually large result. */
export function tradeWarnings(draft: { date: string; pct: number | null }, today: string): Warning[] {
  const out: Warning[] = [];
  if (draft.date > today) out.push({ rule: "future", text: "The date is in the future." });
  if (draft.pct !== null && Math.abs(draft.pct) >= LARGE_RESULT)
    out.push({
      rule: "large",
      text: `A result of ${draft.pct > 0 ? "+" : ""}${draft.pct}% is unusually large. Results are percent of account.`,
    });
  return out;
}
