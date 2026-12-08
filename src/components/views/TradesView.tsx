"use client";
import type { LocalTrade } from "@/lib/offline/db";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { periodTotals } from "@/core/calc";
import type { Trade } from "@/core/types";
import { useJournal, useOnline } from "@/lib/offline/hooks";
import { filterTrades } from "@/lib/filters";
import { NONE, parseFilters, tradesHref, type Filters } from "@/lib/schemas";
import { shortDate, signed, tone } from "@/lib/format";
import { PageHeader, FirstSync } from "../PageHeader";
import { TradeRow } from "../TradeList";
import { useShots } from "../Screenshots";
import { Icon } from "../Icons";

const PAGE = 50;
type Key = Exclude<keyof Filters, "page" | "symbol">;
const LABELS: Record<Key, string> = {
  from: "From",
  to: "To",
  session: "Session",
  setup: "Setup",
  emotion: "Emotion",
  direction: "Direction",
  result: "Result",
  plan: "Plan",
  weekday: "Weekday",
  tag: "Tag",
};
const SHOWN: Record<string, string> = {
  long: "Long",
  short: "Short",
  win: "Win",
  loss: "Loss",
  breakeven: "Breakeven",
  yes: "Followed",
  no: "Not followed",
  [NONE]: "Not set",
};

function Choice({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: [string, string][];
}) {
  return (
    <label className="field">
      {label}
      <select name={name} defaultValue={value ?? ""}>
        <option value="">Any</option>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const NO_ROWS: LocalTrade[] = [];

export function TradesView() {
  const journal = useJournal();
  const shots = useShots(journal?.rows ?? NO_ROWS);
  const online = useOnline();
  const router = useRouter();
  const search = useSearchParams();
  const filters = parseFilters(Object.fromEntries(search.entries()));
  const { page, ...rest } = filters;
  const [open, setOpen] = useState(false);
  const active = (Object.keys(LABELS) as Key[]).filter(
    (k) => rest[k] !== undefined,
  );

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(
      new FormData(event.currentTarget).entries(),
    );
    const next = parseFilters(
      Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    );
    setOpen(false);
    router.push(tradesHref({ ...next, page: 1 }));
  }

  if (!journal?.loaded)
    return (
      <>
        <PageHeader title="Trades" />
        <FirstSync online={online} />
      </>
    );
  const { trades, threshold, lookups } = journal;
  const matches = filterTrades(trades, rest, threshold);
  const shown = matches.slice(0, page * PAGE);
  const days = new Map(
    periodTotals(matches, "day", threshold).map((d) => [d.start, d]),
  );
  const groups: [string, Trade[]][] = [];
  for (const t of shown) {
    const last = groups.at(-1);
    if (last?.[0] === t.date) last[1].push(t);
    else groups.push([t.date, [t]]);
  }
  const sync = new Map(journal.rows.map((r) => [r.id, r.sync]));
  const tagOptions: [string, string][] = [
    ...[...new Set(trades.flatMap((t) => t.tags))]
      .sort()
      .map((t): [string, string] => [t, t]),
    [NONE, "No tags"],
  ];
  const names = (
    kind: "sessions" | "setups" | "emotions",
  ): [string, string][] => [
    ...lookups
      .filter((l) => l.kind === kind)
      .map((l): [string, string] => [
        l.name,
        l.name + (l.archived_at ? " (archived)" : ""),
      ]),
    [NONE, "Not set"],
  ];

  return (
    <>
      <PageHeader title="Trades" />
      <form
        className="inlineForm"
        role="search"
        onSubmit={apply}
        style={{ marginBottom: 12 }}
      >
        {active.map((k) => (
          <input key={k} type="hidden" name={k} value={rest[k]} />
        ))}
        <label className="field" style={{ flex: 1 }}>
          Symbol
          <input
            name="symbol"
            type="search"
            defaultValue={rest.symbol}
            maxLength={20}
            placeholder="e.g. EURUSD"
            autoCapitalize="characters"
            enterKeyHint="search"
          />
        </label>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="filters"
          onClick={() => setOpen(!open)}
        >
          <Icon name="filter" /> Filters{" "}
          {active.length > 0 && (
            <span className="countBadge">{active.length}</span>
          )}
        </button>
      </form>

      {open && (
        <form
          id="filters"
          className="card stack"
          onSubmit={apply}
          style={{ marginBottom: 12 }}
        >
          <input type="hidden" name="symbol" value={rest.symbol} />
          <div
            className="tiles"
            style={{
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              margin: 0,
            }}
          >
            <label className="field">
              From
              <input type="date" name="from" defaultValue={rest.from} />
            </label>
            <label className="field">
              To
              <input type="date" name="to" defaultValue={rest.to} />
            </label>
            <Choice
              name="session"
              label="Session"
              value={rest.session}
              options={names("sessions")}
            />
            <Choice
              name="setup"
              label="Setup"
              value={rest.setup}
              options={names("setups")}
            />
            <Choice
              name="emotion"
              label="Emotion"
              value={rest.emotion}
              options={names("emotions")}
            />
            <Choice
              name="direction"
              label="Direction"
              value={rest.direction}
              options={[
                ["long", "Long"],
                ["short", "Short"],
              ]}
            />
            <Choice
              name="result"
              label="Result"
              value={rest.result}
              options={[
                ["win", "Win"],
                ["loss", "Loss"],
                ["breakeven", "Breakeven"],
              ]}
            />
            <Choice
              name="plan"
              label="Followed the plan?"
              value={rest.plan}
              options={[
                ["yes", "Yes"],
                ["no", "No"],
                [NONE, "Not rated"],
              ]}
            />
            <Choice
              name="weekday"
              label="Weekday"
              value={rest.weekday}
              options={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                (d) => [d, d],
              )}
            />
            <Choice
              name="tag"
              label="Tag"
              value={rest.tag}
              options={tagOptions}
            />
          </div>
          <div className="actions">
            <button>Apply filters</button>
            <button
              type="button"
              className="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {active.length > 0 && (
        <ul
          className="chipGroup"
          aria-label="Active filters"
          style={{ listStyle: "none", padding: 0, margin: "0 0 12px" }}
        >
          {active.map((k) => (
            <li key={k}>
              <Link
                className="chip filterChip"
                href={tradesHref({ ...rest, [k]: undefined })}
                aria-label={`Remove filter ${LABELS[k]}: ${SHOWN[String(rest[k])] ?? rest[k]}`}
              >
                <span className="muted">{LABELS[k]}</span>{" "}
                {SHOWN[String(rest[k])] ?? rest[k]} <Icon name="close" />
              </Link>
            </li>
          ))}
          <li>
            <Link
              className="linkButton"
              href={tradesHref({ symbol: rest.symbol })}
              style={{ display: "inline-flex", alignItems: "center" }}
            >
              Clear all
            </Link>
          </li>
        </ul>
      )}

      <p className="muted" style={{ marginBottom: 12 }}>
        {matches.length} {matches.length === 1 ? "trade" : "trades"} · newest
        first
      </p>

      {matches.length === 0 ? (
        <div className="empty">
          {trades.length ? (
            <>
              <h2>No trades match</h2>
              <p>Change or clear the filters to see more trades.</p>
              <div className="actions">
                <Link className="button outline" href="/trades">
                  Clear filters
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2>No trades yet</h2>
              <p>Log your first trade or import your workbook.</p>
              <div className="actions">
                <Link className="button" href="/trades/new">
                  Add trade
                </Link>
                <Link className="button outline" href="/import">
                  Import workbook
                </Link>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="stack">
          {groups.map(([date, list]) => {
            const day = days.get(date);
            return (
              <section
                key={date}
                className="card dayCard"
                aria-label={shortDate(date)}
              >
                <div className="dayHead">
                  <span>{shortDate(date)}</span>
                  {day && (
                    <small>
                      {day.trades} {day.trades === 1 ? "trade" : "trades"} ·{" "}
                      <b className={"mono " + tone(day.net)}>
                        {signed(day.net)}
                      </b>
                    </small>
                  )}
                </div>
                <ul className="tradeRows">
                  {list.map((t) => (
                    <li key={t.id}>
                      <TradeRow
                        t={t}
                        threshold={threshold}
                        sync={sync.get(t.id)}
                        shots={shots.get(t.id)}
                        showDate={false}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {matches.length > shown.length && (
        <div
          className="actions"
          style={{ marginTop: 16, flexDirection: "column" }}
        >
          <small>
            Showing {shown.length} of {matches.length}
          </small>
          <Link
            className="button quiet"
            href={tradesHref({ ...rest, page: page + 1 })}
            scroll={false}
          >
            Load 50 more
          </Link>
        </div>
      )}
    </>
  );
}
