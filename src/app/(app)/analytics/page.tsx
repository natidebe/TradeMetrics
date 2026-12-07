import Link from "next/link";
import { breakdown, inRange, monthsWithTrades, SMALL_SAMPLE } from "@/core/calc";
import type { Dimension } from "@/core/types";
import { engineTrades, threshold } from "@/lib/data";
import { parsePeriod, yearsOf } from "@/lib/period";
import { PeriodNav } from "@/components/PeriodNav";
import { BreakdownTable } from "@/components/BreakdownTable";

const DIMENSIONS: [Dimension, string][] = [
  ["session", "Session"],
  ["setup", "Setup"],
  ["emotion", "Emotion"],
  ["symbol", "Symbol"],
  ["direction", "Direction"],
  ["weekday", "Weekday"],
  ["plan", "Plan followed"],
];

export default async function Analytics({
  searchParams,
}: {
  searchParams: Promise<{ p?: string | string[] }>;
}) {
  const { p } = await searchParams;
  const [all, limit] = await Promise.all([engineTrades(), threshold()]);
  const months = monthsWithTrades(all);
  const period = parsePeriod(typeof p === "string" ? p : undefined, months);
  const trades = inRange(all, period.from, period.to);
  const range = { from: period.from, to: period.to };
  return (
    <>
      <header>
        <h1>Analytics</h1>
      </header>
      {all.length ? (
        <PeriodNav
          period={period}
          years={yearsOf(months)}
          latestMonth={months.at(-1)}
          path="/analytics"
        />
      ) : (
        <section className="panel">
          <p>
            No trades yet. <Link href="/trades/new">Log a trade</Link> or{" "}
            <Link href="/import">import your workbook</Link> to see breakdowns.
          </p>
        </section>
      )}
      <p className="note">
        These are descriptive statistics for {period.label}. They show what
        happened, not why: a pattern here does not prove that a session, setup
        or emotion caused the result. Rows with fewer than {SMALL_SAMPLE}{" "}
        trades are marked <span className="badge">small sample</span>. Tap a
        row to see its trades.
      </p>
      {all.length > 0 &&
        DIMENSIONS.map(([dim, title]) => (
          <section className="panel" key={dim}>
            <h2>{title}</h2>
            <BreakdownTable
              rows={breakdown(trades, dim, limit)}
              filter={dim}
              caption={title}
              range={range}
            />
          </section>
        ))}
    </>
  );
}
