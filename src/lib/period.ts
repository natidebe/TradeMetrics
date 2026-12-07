import { monthEnd } from "../core/calc";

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

/** Years that hold trades, newest first, for the period selector. */
export function yearsOf(months: string[]) {
  return [...new Set(months.map((m) => m.slice(0, 4)))].sort().reverse();
}
