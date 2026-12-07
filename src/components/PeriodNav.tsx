import Link from "next/link";
import type { Period } from "@/lib/period";
import { Icon } from "./Icons";

/** Month / Year / All-time plus previous-next arrows, all stored in ?p=. */
export function PeriodNav({
  period,
  months,
  path,
}: {
  period: Period;
  /** Months with trades, oldest first. */
  months: string[];
  path: string;
}) {
  const href = (p: string) => `${path}?p=${p}`;
  const latest = months.at(-1);
  const year = period.kind === "all" ? latest?.slice(0, 4) : period.key.slice(0, 4);
  const monthTarget =
    period.kind === "month" ? period.key : (months.filter((m) => m.startsWith(year ?? "")).at(-1) ?? latest);
  return (
    <div className="period" role="navigation" aria-label="Period">
      <div className="segmented">
        {monthTarget && (
          <Link href={href(monthTarget)} aria-current={period.kind === "month" ? "true" : undefined}>
            Month
          </Link>
        )}
        {year && (
          <Link href={href(year)} aria-current={period.kind === "year" ? "true" : undefined}>
            Year
          </Link>
        )}
        <Link href={href("all")} aria-current={period.kind === "all" ? "true" : undefined}>
          All-time
        </Link>
      </div>
      <div className="periodStep">
        {period.prev ? (
          <Link href={href(period.prev)} aria-label={"Previous " + period.kind}>
            <Icon name="left" />
          </Link>
        ) : (
          <span />
        )}
        <strong aria-live="polite">{period.label}</strong>
        {period.next ? (
          <Link href={href(period.next)} aria-label={"Next " + period.kind}>
            <Icon name="right" />
          </Link>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}
