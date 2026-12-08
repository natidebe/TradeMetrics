// The one calculation engine (AGENTS.md Section 4). Pure functions only:
// no React, no network, no clock. Sums run in integer thousandths of a percent.
import type {
  BreakdownRow,
  CalendarWeek,
  Dimension,
  EquityPoint,
  Grain,
  Kpis,
  Mode,
  Outcome,
  PeriodTotal,
  ProcessRow,
  Trade,
} from "./types";

export const DEFAULT_THRESHOLD = 0.2;
export const SMALL_SAMPLE = 10;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function toThousandths(pct: number) {
  return Math.round(pct * 1000);
}
export function fromThousandths(n: number) {
  return n / 1000;
}
function ratio(a: number, b: number) {
  return b === 0 ? null : a / b;
}

export function outcome(pct: number, threshold = DEFAULT_THRESHOLD): Outcome {
  const units = toThousandths(pct),
    limit = toThousandths(threshold);
  return units > limit ? "win" : units < -limit ? "loss" : "breakeven";
}

function compare(a: string | null, b: string | null) {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a < b ? -1 : 1;
}
/** Date, then time (nulls first), then created, then id. Returns a new array. */
export function sortTrades(trades: readonly Trade[]) {
  return [...trades].sort(
    (a, b) =>
      compare(a.date, b.date) ||
      compare(a.time, b.time) ||
      compare(a.created, b.created) ||
      compare(a.id, b.id),
  );
}

/** Trades with from <= date <= to (inclusive, YYYY-MM-DD). */
export function inRange(trades: readonly Trade[], from?: string, to?: string) {
  return trades.filter(
    (t) => (!from || t.date >= from) && (!to || t.date <= to),
  );
}

/** Distinct YYYY-MM months that hold trades, oldest first. */
export function monthsWithTrades(trades: readonly Trade[]) {
  return [...new Set(trades.map((t) => t.date.slice(0, 7)))].sort();
}

// ---- UTC date helpers -------------------------------------------------------
function utc(date: string) {
  return new Date(date + "T00:00:00Z");
}
function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}
export function addDays(date: string, days: number) {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}
export function weekStart(date: string) {
  const day = utc(date).getUTCDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}
export function weekday(date: string) {
  return WEEKDAYS[utc(date).getUTCDay()];
}
export function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  return iso(new Date(Date.UTC(y, m, 0)));
}

// ---- KPIs -------------------------------------------------------------------
function longestRun(outcomes: Outcome[], target: Outcome) {
  let best = 0,
    run = 0;
  for (const o of outcomes) {
    run = o === target ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function kpis(
  trades: readonly Trade[],
  threshold = DEFAULT_THRESHOLD,
  mode: Mode = "additive",
): Kpis {
  const sorted = sortTrades(trades);
  const units = sorted.map((t) => toThousandths(t.pct));
  const outcomes = sorted.map((t) => outcome(t.pct, threshold));
  const sum = (pick: (u: number, o: Outcome) => boolean) =>
    units.reduce((s, u, i) => (pick(u, outcomes[i]) ? s + u : s), 0);
  const count = (o: Outcome) => outcomes.filter((x) => x === o).length;
  const n = sorted.length,
    wins = count("win"),
    losses = count("loss");
  const winSum = sum((_, o) => o === "win"),
    lossSum = sum((_, o) => o === "loss");
  const grossWin = sum((u) => u > 0),
    grossLoss = Math.abs(sum((u) => u < 0));
  const days = new Map<string, number>();
  sorted.forEach((t, i) => days.set(t.date, (days.get(t.date) ?? 0) + units[i]));
  const avgWin = ratio(winSum, wins * 1000),
    avgLoss = ratio(lossSum, losses * 1000);
  const curve = equity(sorted, mode);
  return {
    trades: n,
    wins,
    losses,
    breakevens: count("breakeven"),
    winRate: ratio(wins, n),
    dayWinRate: ratio([...days.values()].filter((v) => v > 0).length, days.size),
    expectancy: ratio(winSum + lossSum, n * 1000),
    profitFactor: ratio(grossWin, grossLoss),
    net: fromThousandths(sum(() => true)),
    avgWin,
    avgLoss,
    payoff: avgWin !== null && avgLoss ? avgWin / Math.abs(avgLoss) : null,
    best: n ? fromThousandths(Math.max(...units)) : null,
    worst: n ? fromThousandths(Math.min(...units)) : null,
    maxWinStreak: longestRun(outcomes, "win"),
    maxLossStreak: longestRun(outcomes, "loss"),
    daysTraded: days.size,
    maxDrawdown: curve.reduce((m, p) => Math.max(m, p.drawdown), 0),
    bestSession: bestSession(sorted),
  };
}

function bestSession(trades: readonly Trade[]) {
  const rows = breakdown(trades, "session").filter((r) => r.key !== null);
  rows.sort(
    (a, b) => b.avg - a.avg || b.trades - a.trades || compare(a.label, b.label),
  );
  return rows[0]?.label ?? null;
}

// ---- Equity -----------------------------------------------------------------
/**
 * Additive: running sum, peak starts at 0, drawdown in percent points.
 * Compounded: growth of (1 + pct/100), cum and peak as percent return,
 * drawdown as the percent fall from peak equity.
 */
export function equity(trades: readonly Trade[], mode: Mode): EquityPoint[] {
  const points: EquityPoint[] = [];
  let sum = 0,
    top = 0,
    value = 1,
    high = 1;
  sortTrades(trades).forEach((t, i) => {
    const base = { n: i + 1, date: t.date, symbol: t.symbol, pct: t.pct };
    if (mode === "additive") {
      sum += toThousandths(t.pct);
      top = Math.max(top, sum);
      points.push({
        ...base,
        cum: fromThousandths(sum),
        peak: fromThousandths(top),
        drawdown: fromThousandths(top - sum),
      });
    } else {
      value *= 1 + t.pct / 100;
      high = Math.max(high, value);
      points.push({
        ...base,
        cum: (value - 1) * 100,
        peak: (high - 1) * 100,
        drawdown: ((high - value) / high) * 100,
      });
    }
  });
  return points;
}

// ---- Period totals and calendar --------------------------------------------
function periodKey(date: string, grain: Grain) {
  return grain === "day"
    ? date
    : grain === "week"
      ? weekStart(date)
      : date.slice(0, 7) + "-01";
}

/**
 * Fewer points for drawing a long equity curve: each bucket keeps its highest,
 * lowest and deepest-drawdown point, in order, plus the first and last point,
 * so no peak or trough disappears. Display only: metrics use every point.
 */
export function thinEquity(points: readonly EquityPoint[], max = 400): EquityPoint[] {
  if (points.length <= max) return [...points];
  const size = Math.ceil(points.length / Math.floor(max / 3));
  const keep = new Set<number>([0, points.length - 1]);
  for (let start = 0; start < points.length; start += size) {
    let hi = start,
      lo = start,
      dd = start;
    for (let i = start; i < Math.min(start + size, points.length); i++) {
      if (points[i].cum > points[hi].cum) hi = i;
      if (points[i].cum < points[lo].cum) lo = i;
      if (points[i].drawdown > points[dd].drawdown) dd = i;
    }
    keep.add(hi).add(lo).add(dd);
  }
  return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}
export function periodTotals(
  trades: readonly Trade[],
  grain: Grain,
  threshold = DEFAULT_THRESHOLD,
): PeriodTotal[] {
  const map = new Map<string, { trades: number; wins: number; net: number }>();
  for (const t of trades) {
    const key = periodKey(t.date, grain);
    const row = map.get(key) ?? { trades: 0, wins: 0, net: 0 };
    row.trades++;
    if (outcome(t.pct, threshold) === "win") row.wins++;
    row.net += toThousandths(t.pct);
    map.set(key, row);
  }
  return [...map.entries()]
    .sort(([a], [b]) => compare(a, b))
    .map(([start, r]) => ({ start, ...r, net: fromThousandths(r.net) }));
}

/**
 * Monday-first grid for one month. Days outside the month carry no trades;
 * week totals count only days inside the month.
 */
export function calendarMonth(
  trades: readonly Trade[],
  year: number,
  month: number,
): CalendarWeek[] {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = monthEnd(first.slice(0, 7));
  const days = new Map(
    periodTotals(inRange(trades, first, last), "day").map((d) => [d.start, d]),
  );
  const weeks: CalendarWeek[] = [];
  for (let start = weekStart(first); start <= last; start = addDays(start, 7)) {
    const cells = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      const d = days.get(date);
      return {
        date,
        inMonth: date >= first && date <= last,
        trades: d?.trades ?? 0,
        net: d?.net ?? 0,
      };
    });
    weeks.push({
      start,
      days: cells,
      trades: cells.reduce((s, c) => s + c.trades, 0),
      net: fromThousandths(
        cells.reduce((s, c) => s + toThousandths(c.net), 0),
      ),
    });
  }
  return weeks;
}

// ---- Breakdowns -------------------------------------------------------------
/** The values a trade counts under. Only tags give more than one. */
function dimensionKeys(t: Trade, dim: Dimension): (string | null)[] {
  if (dim === "tag") return t.tags.length ? [...new Set(t.tags)] : [null];
  return [dimensionKey(t, dim)];
}
function dimensionKey(t: Trade, dim: Exclude<Dimension, "tag">): string | null {
  switch (dim) {
    case "session":
      return t.session;
    case "setup":
      return t.setup;
    case "emotion":
      return t.emotion;
    case "symbol":
      return t.symbol;
    case "direction":
      return t.direction;
    case "weekday":
      return weekday(t.date);
    case "plan":
      return t.plan === null ? null : t.plan ? "yes" : "no";
  }
}
function dimensionLabel(key: string | null, dim: Dimension) {
  if (key === null) return dim === "plan" ? "Not rated" : "(none)";
  if (dim === "direction") return key === "long" ? "Long" : "Short";
  if (dim === "plan") return key === "yes" ? "Followed" : "Not followed";
  return key;
}

/** One row per value of the dimension, highest net first. A trade with several tags counts under each. */
export function breakdown(
  trades: readonly Trade[],
  dim: Dimension,
  threshold = DEFAULT_THRESHOLD,
): BreakdownRow[] {
  const groups = new Map<string | null, number[]>();
  for (const t of trades)
    for (const key of dimensionKeys(t, dim)) {
      const units = groups.get(key);
      if (units) units.push(toThousandths(t.pct));
      else groups.set(key, [toThousandths(t.pct)]);
    }
  return [...groups.entries()]
    .map(([key, units]) => {
      const net = units.reduce((s, u) => s + u, 0);
      const grossWin = units.filter((u) => u > 0).reduce((s, u) => s + u, 0);
      const grossLoss = Math.abs(
        units.filter((u) => u < 0).reduce((s, u) => s + u, 0),
      );
      const wins = units.filter(
        (u) => outcome(fromThousandths(u), threshold) === "win",
      ).length;
      return {
        key,
        label: dimensionLabel(key, dim),
        trades: units.length,
        wins,
        winRate: wins / units.length,
        net: fromThousandths(net),
        avg: net / units.length / 1000,
        grossWin: fromThousandths(grossWin),
        grossLoss: fromThousandths(grossLoss),
        profitFactor: ratio(grossWin, grossLoss),
        best: fromThousandths(Math.max(...units)),
        worst: fromThousandths(Math.min(...units)),
      };
    })
    .sort((a, b) => b.net - a.net || compare(a.label, b.label));
}

/** Process versus outcome: did following the plan line up with the result? Fixed row order. */
export function processOutcome(trades: readonly Trade[], threshold = DEFAULT_THRESHOLD): ProcessRow[] {
  const rows: ProcessRow[] = (["yes", "no", "unrated"] as const).map((plan) => ({
    plan,
    trades: 0,
    wins: 0,
    losses: 0,
    breakevens: 0,
    net: 0,
  }));
  for (const t of trades) {
    const row = rows[t.plan === true ? 0 : t.plan === false ? 1 : 2];
    const o = outcome(t.pct, threshold);
    row.trades++;
    if (o === "win") row.wins++;
    else if (o === "loss") row.losses++;
    else row.breakevens++;
    row.net += toThousandths(t.pct);
  }
  return rows.map((r) => ({ ...r, net: fromThousandths(r.net) }));
}
