import Link from "next/link";
import {
  breakdown,
  calendarMonth,
  equity,
  inRange,
  kpis,
  monthsWithTrades,
  periodTotals,
} from "@/core/calc";
import { engineTrades, listTrades, threshold } from "@/lib/data";
import { parsePeriod, yearsOf } from "@/lib/period";
import { monthName, percent, ratio, shortDate, signed, tone } from "@/lib/format";
import { TradeList } from "@/components/TradeList";
import { PeriodNav } from "@/components/PeriodNav";
import { CalendarGrid } from "@/components/CalendarGrid";
import { EquityChart } from "@/components/EquityChart";
import { PeriodBars } from "@/components/PeriodBars";
import { BreakdownTable } from "@/components/BreakdownTable";

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ p?: string | string[] }>;
}) {
  const { p } = await searchParams;
  const [all, limit] = await Promise.all([engineTrades(), threshold()]);
  const months = monthsWithTrades(all);
  const period = parsePeriod(typeof p === "string" ? p : undefined, months);
  const range = { from: period.from, to: period.to };
  const trades = inRange(all, period.from, period.to);
  const recent = await listTrades({ ...range, page: 1 }, 5);
  if (!all.length)
    return (
      <>
        <header>
          <h1>Dashboard</h1>
        </header>
        <section className="panel">
          <h2>No trades yet</h2>
          <p>
            <Link href="/trades/new">Log your first trade</Link> or{" "}
            <Link href="/import">import your workbook</Link> to see your
            performance here.
          </p>
        </section>
      </>
    );
  const k = kpis(trades, limit);
  const monthly = period.kind === "month";
  const bars = periodTotals(trades, monthly ? "week" : "month", limit).map((r) => ({
    ...r,
    label: monthly ? shortDate(r.start).slice(4) : monthName(r.start),
  }));
  const tiles: [string, string | number, number | null][] = [
    ["Total trades", k.trades, null],
    ["Win % by trade", percent(k.winRate), null],
    ["Win % by day", percent(k.dayWinRate), null],
    ["Expectancy", signed(k.expectancy), k.expectancy],
    ["Profit factor", ratio(k.profitFactor), null],
    ["Average win", signed(k.avgWin), k.avgWin],
    ["Average loss", signed(k.avgLoss), k.avgLoss],
    ["Max drawdown", signed(-k.maxDrawdown), -k.maxDrawdown],
    ["Longest win streak", k.maxWinStreak, null],
    ["Longest loss streak", k.maxLossStreak, null],
    ["Best session", k.bestSession ?? "—", null],
    ["Days traded", k.daysTraded, null],
  ];
  return (
    <>
      <header>
        <h1>Dashboard</h1>
      </header>
      <PeriodNav
        period={period}
        years={yearsOf(months)}
        latestMonth={months.at(-1)}
        path="/"
      />
      <section className="hero">
        <span>Net · {period.label}</span>
        <strong className={k.net < 0 ? "netLoss" : k.net > 0 ? "netGain" : "netFlat"}>
          {signed(k.net)}
        </strong>
        <span>
          {k.wins} wins · {k.losses} losses · {k.breakevens} breakeven
        </span>
      </section>
      {k.trades === 0 && (
        <section className="panel">
          <p>
            No trades in {period.label}. Pick another period above or{" "}
            <Link href="/trades/new">add a trade</Link>.
          </p>
        </section>
      )}
      <dl className="tiles">
        {tiles.map(([title, value, sign]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd className={sign === null ? undefined : tone(sign)}>{value}</dd>
          </div>
        ))}
      </dl>
      <section className="panel">
        <h2>Equity and drawdown</h2>
        <EquityChart
          additive={{ points: equity(trades, "additive"), maxDrawdown: k.maxDrawdown }}
          compounded={{
            points: equity(trades, "compounded"),
            maxDrawdown: kpis(trades, limit, "compounded").maxDrawdown,
          }}
        />
      </section>
      {monthly && period.from && (
        <section className="panel">
          <h2>Calendar</h2>
          <CalendarGrid
            label={period.label}
            weeks={calendarMonth(
              trades,
              Number(period.from.slice(0, 4)),
              Number(period.from.slice(5, 7)),
            )}
          />
        </section>
      )}
      <section className="panel">
        <h2>{monthly ? "Weekly" : "Monthly"} totals</h2>
        <PeriodBars rows={bars} caption={monthly ? "Week starting" : "Month"} />
      </section>
      <section className="panel">
        <h2>Sessions</h2>
        <BreakdownTable
          rows={breakdown(trades, "session", limit)}
          filter="session"
          caption="Session"
          range={range}
        />
      </section>
      <section className="panel">
        <div className="sectionTitle">
          <h2>Last 5 trades</h2>
          <Link href="/trades">View all</Link>
        </div>
        {recent.rows.length ? (
          <TradeList rows={recent.rows} />
        ) : (
          <p>
            No trades in {period.label}. <Link href="/trades/new">Add a trade</Link>.
          </p>
        )}
      </section>
    </>
  );
}
