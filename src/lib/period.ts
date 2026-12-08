import { addDays, monthEnd, weekStart } from "../core/calc";

export type Period = {
  kind: "month" | "year" | "all";
  /** The value for ?p= : 2026-08, 2026 or all. */
  key: string;
  label: string;
  from?: string;
  to?: string;
  prev?: string;
  next?: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + by;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/**
 * Reads ?p=. An invalid or missing value falls back to the latest month that
 * has trades, or All-time when there are none.
 * `months` is the sorted list from monthsWithTrades.
 */
export function parsePeriod(raw: string | undefined, months: string[]): Period {
  const value =
    raw && /^(all|\d{4}|\d{4}-(0[1-9]|1[0-2]))$/.test(raw) ? raw : months.at(-1) ?? "all";
  if (value === "all") return { kind: "all", key: "all", label: "All-time" };
  if (value.length === 4)
    return {
      kind: "year",
      key: value,
      label: value,
      from: `${value}-01-01`,
      to: `${value}-12-31`,
      prev: String(Number(value) - 1),
      next: String(Number(value) + 1),
    };
  return {
    kind: "month",
    key: value,
    label: monthLabel(value),
    from: `${value}-01`,
    to: monthEnd(value),
    prev: shiftMonth(value, -1),
    next: shiftMonth(value, 1),
  };
}

export type ReviewPeriod = {
  period: "week" | "month";
  /** First day: a Monday for weeks, the 1st for months. */
  start: string;
  from: string;
  to: string;
  label: string;
  /** Query strings for the neighbouring periods: w=YYYY-MM-DD or m=YYYY-MM. */
  prev: string;
  next: string;
};

const short = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

/**
 * Reads ?w= (any day of the week) or ?m= (YYYY-MM) for the Review page.
 * Missing or invalid values give the week that holds `today`.
 */
export function parseReviewPeriod(w: string | null, m: string | null, today: string): ReviewPeriod {
  if (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m))
    return {
      period: "month",
      start: m + "-01",
      from: m + "-01",
      to: monthEnd(m),
      label: monthLabel(m),
      prev: "m=" + shiftMonth(m, -1),
      next: "m=" + shiftMonth(m, 1),
    };
  const day = w && /^\d{4}-\d{2}-\d{2}$/.test(w) && !Number.isNaN(Date.parse(w)) ? w : today;
  const start = weekStart(day);
  const to = addDays(start, 6);
  return {
    period: "week",
    start,
    from: start,
    to,
    label: `${short(start)} – ${short(to)} ${to.slice(0, 4)}`,
    prev: "w=" + addDays(start, -7),
    next: "w=" + addDays(start, 7),
  };
}
