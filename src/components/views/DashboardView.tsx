"use client";
import type { LocalTrade } from "@/lib/offline/db";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  breakdown,
  calendarMonth,
  equity,
  inRange,
  kpis,
  monthsWithTrades,
  periodTotals,
  SMALL_SAMPLE,
  sortTrades,
} from "@/core/calc";
import { useJournal, useOnline } from "@/lib/offline/hooks";
import { parsePeriod } from "@/lib/period";
import {
  drawdown,
  monthName,
  percent,
  plural,
  ratio,
  shortDate,
  signed,
  tone,
} from "@/lib/format";
import { tradesHref } from "@/lib/schemas";
import { PageHeader, FirstSync } from "../PageHeader";
import { PeriodNav } from "../PeriodNav";
import { CalendarGrid } from "../CalendarGrid";
import { EquityChart } from "../EquityChart";
import { PeriodBars } from "../PeriodBars";
import { BreakdownTable } from "../BreakdownTable";
import { TradeList } from "../TradeList";
import { useShots } from "../Screenshots";

const NO_ROWS: LocalTrade[] = [];

export function DashboardView() {
  const journal = useJournal();
  const shots = useShots(journal?.rows ?? NO_ROWS);
  const online = useOnline();
  const p = useSearchParams().get("p") ?? undefined;
  if (!journal?.loaded)
    return (
      <>
        <PageHeader title="Dashboard" />
        <FirstSync online={online} />
      </>
    );
  const { trades: all, threshold } = journal;
  const months = monthsWithTrades(all);
  const period = parsePeriod(p, months);
  const trades = inRange(all, period.from, period.to);
  const range = { from: period.from, to: period.to };
  if (!all.length)
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="empty">
          <h2>No trades yet</h2>
          <p>
            Log your first trade, or import your Excel workbook to see your
            performance here.
          </p>
          <div className="actions">
            <Link className="button" href="/trades/new">
              Add trade
            </Link>
            <Link className="button outline" href="/import">
              Import workbook
            </Link>
          </div>
        </div>
      </>
    );
  const k = kpis(trades, threshold);
  const monthly = period.kind === "month";
  const bars = periodTotals(trades, monthly ? "week" : "month", threshold).map(
    (r) => ({
      ...r,
      label: monthly
        ? weekLabel(r.start, period.from!, period.to!)
        : monthName(r.start),
    }),
  );
  const sync = new Map(journal.rows.map((r) => [r.id, r.sync]));
  const recent = sortTrades(trades).slice(-5).reverse();
  // A dash alone does not say why a figure is missing.
  const noLosses = k.losses === 0 ? "no losses yet" : undefined;
  const pfNote = k.profitFactor === null ? "n/a, no losses yet" : undefined;
  const tiles: [string, string, number | null, string?][] = [
    ["Total trades", String(k.trades), null],
    ["Win % · day", percent(k.dayWinRate), null],
    ["Days traded", String(k.daysTraded), null],
    ["Avg win", signed(k.avgWin), k.avgWin, k.wins === 0 ? "no wins yet" : undefined],
    ["Avg loss", signed(k.avgLoss), k.avgLoss, noLosses],
    ["Max drawdown", drawdown(k.maxDrawdown), -k.maxDrawdown],
    ["Win streak", String(k.maxWinStreak), null],
    ["Loss streak", String(k.maxLossStreak), null],
  ];
  const small = k.trades > 0 && k.trades < SMALL_SAMPLE;
  return (
    <>
      <PageHeader title="Dashboard" />
      <PeriodNav period={period} months={months} path="/" />

      {k.trades === 0 && (
        <div className="empty" style={{ marginBottom: 16 }}>
          <h2>No trades in {period.label}</h2>
          <p>Log one now, or look at a period that has trades.</p>
          <div className="actions">
            <Link className="button" href="/trades/new">
              Add trade
            </Link>
            <Link className="button outline" href="/?p=all">
              All-time
            </Link>
          </div>
        </div>
      )}

      {/* Phone: hero number and key rows */}
      <section className="heroBlock" aria-label="Net return">
        <div className="heroTop label">
          <span>Net return</span>
          <span>{period.label}</span>
        </div>
        <strong className={"heroNum " + tone(k.net)}>{signed(k.net)}</strong>
        <div className="tagRow">
          <span className="tag lime">{plural(k.wins, "win")}</span>
          <span className="tag">{plural(k.losses, "loss", "losses")}</span>
          <span className="tag">{k.breakevens} BE</span>
        </div>
      </section>
      {small && (
        <p className="note">
          Small sample: {plural(k.trades, "trade")}. Rates and ratios settle
          as you log more; under {SMALL_SAMPLE} trades they can swing widely.
        </p>
      )}
      <dl className="keyRows">
        <div>
          <dt className="label">Win % · trade</dt>
          <dd>{percent(k.winRate)}</dd>
        </div>
        <div>
          <dt className="label">Profit factor</dt>
          <dd>
            {ratio(k.profitFactor)}
            {pfNote && <small className="ddNote">{pfNote}</small>}
          </dd>
        </div>
        <div>
          <dt className="label">Expectancy</dt>
          <dd className={tone(k.expectancy)}>{signed(k.expectancy)}</dd>
        </div>
      </dl>

      {/* Tablet and desktop: four large cards */}
      <dl className="bigCards">
        <div className="card lime">
          <dt className="label">Net return</dt>
          <dd>{signed(k.net)}</dd>
          <small>
            {plural(k.trades, "trade")} · {plural(k.daysTraded, "day")}
          </small>
        </div>
        <div className="card">
          <dt className="label">Win % · trade</dt>
          <dd>{percent(k.winRate)}</dd>
          <small>
            {k.wins} wins · {k.losses} losses · {k.breakevens} BE
          </small>
        </div>
        <div className="card">
          <dt className="label">Profit factor</dt>
          <dd>{ratio(k.profitFactor)}</dd>
          <small>{pfNote ?? "Gross win ÷ gross loss"}</small>
        </div>
        <div className="card">
          <dt className="label">Expectancy</dt>
          <dd className={tone(k.expectancy)}>{signed(k.expectancy)}</dd>
          <small>Average per trade</small>
        </div>
      </dl>

      <dl className="tiles">
        {tiles.map(([title, value, sign, note]) => (
          <div key={title} className="tile">
            <dt className="label">{title}</dt>
            <dd className={sign === null ? undefined : tone(sign)}>
              {value}
              {note && <small className="ddNote">{note}</small>}
            </dd>
          </div>
        ))}
        <div className="tile">
          <dt className="label">Best session</dt>
          <dd className="text">{k.bestSession ?? "—"}</dd>
        </div>
      </dl>

      <div className="dashGrid">
        <section className="card">
          <EquityChart
            additive={{
              points: equity(trades, "additive"),
              maxDrawdown: k.maxDrawdown,
            }}
            compounded={{
              points: equity(trades, "compounded"),
              maxDrawdown: kpis(trades, threshold, "compounded").maxDrawdown,
            }}
          />
        </section>
        {monthly && period.from && (
          <section className="card">
            <div className="cardHead">
              <h2>Calendar</h2>
              <small>Net % · trades · tap a day</small>
            </div>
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
      </div>

      <div className="dashRow">
        <section className="card">
          <div className="cardHead">
            <h2>{monthly ? "Weekly" : "Monthly"} net</h2>
          </div>
          <PeriodBars
            rows={bars}
            caption={monthly ? "Net by week" : "Net by month"}
          />
        </section>
        <section className="card">
          <div className="cardHead">
            <h2>By session</h2>
            <Link href={"/analytics" + (p ? "?p=" + period.key : "")}>
              Analytics
            </Link>
          </div>
          <BreakdownTable
            rows={breakdown(trades, "session", threshold)}
            filter="session"
            caption="Session"
            range={range}
          />
        </section>
        <section className="card">
          <div className="cardHead">
            <h2>Last 5 trades</h2>
            <Link href={tradesHref(range)}>All trades</Link>
          </div>
          {recent.length ? (
            <TradeList
              trades={recent}
              threshold={threshold}
              sync={sync}
              shots={shots}
            />
          ) : (
            <p className="muted">No trades in {period.label}.</p>
          )}
        </section>
      </div>
    </>
  );
}

/** "Nov 2–6": Monday to Friday of the week, kept inside the month. */
function weekLabel(monday: string, monthStart: string, monthEnd: string) {
  const fri = new Date(monday + "T00:00:00Z");
  fri.setUTCDate(fri.getUTCDate() + 4);
  const start = monday < monthStart ? monthStart : monday;
  const fridayIso = fri.toISOString().slice(0, 10);
  const end = fridayIso > monthEnd ? monthEnd : fridayIso;
  const [d1, m1] = shortDate(start).slice(4).split(" ");
  const [d2] = shortDate(end).slice(4).split(" ");
  return start >= end ? `${m1} ${d1}` : `${m1} ${d1}–${d2}`;
}
