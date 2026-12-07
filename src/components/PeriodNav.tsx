import Link from "next/link";
import type { Period } from "@/lib/period";

/** Month arrows plus year and All-time choices, all stored in ?p=. */
export function PeriodNav({
  period,
  years,
  latestMonth,
  path,
}: {
  period: Period;
  years: string[];
  latestMonth: string | undefined;
  path: string;
}) {
  const href = (p: string) => `${path}?p=${p}`;
  return (
    <div className="period" role="navigation" aria-label="Period">
      <div className="periodStep">
        {period.prev ? (
          <Link href={href(period.prev)} aria-label={"Previous " + period.kind}>
            ‹
          </Link>
        ) : (
          <span />
        )}
        <strong aria-live="polite">{period.label}</strong>
        {period.next ? (
          <Link href={href(period.next)} aria-label={"Next " + period.kind}>
            ›
          </Link>
        ) : (
          <span />
        )}
      </div>
      <div className="chips">
        {latestMonth && (
          <Link
            href={href(latestMonth)}
            aria-current={period.kind === "month" ? "true" : undefined}
          >
            Month
          </Link>
        )}
        {years.map((y) => (
          <Link key={y} href={href(y)} aria-current={period.key === y ? "true" : undefined}>
            {y}
          </Link>
        ))}
        <Link href={href("all")} aria-current={period.kind === "all" ? "true" : undefined}>
          All-time
        </Link>
      </div>
    </div>
  );
}
