"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { breakdown, inRange, monthsWithTrades, processOutcome, SMALL_SAMPLE } from "@/core/calc";
import type { Dimension } from "@/core/types";
import { useJournal, useOnline } from "@/lib/offline/hooks";
import { parsePeriod } from "@/lib/period";
import { plural } from "@/lib/format";
import { PageHeader, FirstSync } from "../PageHeader";
import { PeriodNav } from "../PeriodNav";
import { BreakdownCards } from "../BreakdownTable";
import { ProcessTable } from "../ProcessTable";
import { Icon } from "../Icons";

const DIMENSIONS: [Dimension, string, string, string][] = [
  ["session", "Session", "session", "sessions"],
  ["setup", "Setup", "setup", "setups"],
  ["emotion", "Emotion", "emotion", "emotions"],
  ["symbol", "Symbol", "symbol", "symbols"],
  ["direction", "Direction", "direction", "directions"],
  ["weekday", "Weekday", "weekday", "weekdays"],
  ["plan", "Plan", "plan rating", "plan ratings"],
  ["tag", "Tag", "tag", "tags"],
];
const PROCESS = "process";

export function AnalyticsView() {
  const journal = useJournal();
  const online = useOnline();
  const params = useSearchParams();
  const p = params.get("p") ?? undefined;
  const process = params.get("dim") === PROCESS;
  const dim = DIMENSIONS.find(([d]) => d === params.get("dim")) ?? DIMENSIONS[0];
  if (!journal?.loaded)
    return (
      <>
        <PageHeader title="Analytics" />
        <FirstSync online={online} />
      </>
    );
  const { trades: all, threshold } = journal;
  const months = monthsWithTrades(all);
  const period = parsePeriod(p, months);
  const trades = inRange(all, period.from, period.to);
  const rows = breakdown(trades, dim[0], threshold);
  const query = (d: Dimension | typeof PROCESS) => `/analytics?p=${period.key}&dim=${d}`;
  return (
    <>
      <PageHeader title="Analytics" />
      {all.length > 0 && <PeriodNav period={period} months={months} path={"/analytics"} />}
      <details className="note aboutNote">
        <summary>
          <Icon name="info" />
          <span>About these numbers</span>
        </summary>
        <p>
          Descriptive statistics from your log. They show what happened, not what caused it. Rows with fewer than{" "}
          {SMALL_SAMPLE} trades are marked small sample.
        </p>
      </details>
      <nav className="tabs" aria-label="Breakdown">
        {DIMENSIONS.map(([d, title]) => (
          <Link key={d} href={query(d)} aria-current={!process && d === dim[0] ? "true" : undefined} scroll={false}>
            {title}
          </Link>
        ))}
        <Link href={query(PROCESS)} aria-current={process ? "true" : undefined} scroll={false}>
          Process
        </Link>
      </nav>
      {rows.length === 0 ? (
        <div className="empty">
          <h2>No trades in {period.label}</h2>
          <p>Log a trade or choose a period that has trades.</p>
          <div className="actions">
            <Link className="button" href="/trades/new">
              Add trade
            </Link>
            <Link className="button outline" href={`/analytics?p=all&dim=${dim[0]}`}>
              All-time
            </Link>
          </div>
        </div>
      ) : process ? (
        <ProcessTable rows={processOutcome(trades, threshold)} range={{ from: period.from, to: period.to }} />
      ) : (
        <>
          <div className="cardHead">
            <small>
              {plural(rows.length, dim[2], dim[3])} · {plural(trades.length, "trade")}
            </small>
            <small>Sorted by net</small>
          </div>
          <BreakdownCards rows={rows} filter={dim[0]} range={{ from: period.from, to: period.to }} />
        </>
      )}
    </>
  );
}
