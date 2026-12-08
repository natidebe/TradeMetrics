import Link from "next/link";
import { SMALL_SAMPLE } from "@/core/calc";
import type { BreakdownRow } from "@/core/types";
import { NONE, tradesHref, type Filters } from "@/lib/schemas";
import { percent, ratio, signed, tone } from "@/lib/format";

export type FilterKey = "session" | "setup" | "emotion" | "symbol" | "direction" | "weekday" | "plan" | "tag";
type Range = Pick<Filters, "from" | "to">;
const href = (r: BreakdownRow, filter: FilterKey, range: Range) =>
  tradesHref({ ...range, [filter]: r.key ?? NONE });

/** Compact table used on the dashboard (session, trades, win %, net). */
export function BreakdownTable({
  rows,
  filter,
  caption,
  range,
}: {
  rows: BreakdownRow[];
  filter: FilterKey;
  caption: string;
  range: Range;
}) {
  if (!rows.length) return <p className="muted">No trades in this period.</p>;
  return (
    <div className="scroll">
      <table className="data">
        <caption className="srOnly">{caption} breakdown</caption>
        <thead>
          <tr>
            <th scope="col">{caption}</th>
            <th scope="col">Trades</th>
            <th scope="col">Win %</th>
            <th scope="col">Net</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row" style={{ fontWeight: 400 }}>
                <Link href={href(r, filter, range)}>{r.label}</Link>
                {r.trades < SMALL_SAMPLE && <span className="srOnly"> (small sample)</span>}
              </th>
              <td>{r.trades}</td>
              <td>{percent(r.winRate)}</td>
              <td className={tone(r.net)}>{signed(r.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One card per row with every column (Analytics). */
export function BreakdownCards({
  rows,
  filter,
  range,
}: {
  rows: BreakdownRow[];
  filter: FilterKey;
  range: Range;
}) {
  const scale = Math.max(...rows.map((r) => Math.abs(r.net)), 0) || 1;
  return (
    <div className="stack statsList">
      {rows.map((r) => (
        <Link key={r.label} className="card statCard" href={href(r, filter, range)}>
          <div className="top">
            <h3>{r.label}</h3>
            {r.trades < SMALL_SAMPLE && <span className="badge warn">Small sample</span>}
            <span className={"net " + tone(r.net)}>{signed(r.net)}</span>
          </div>
          <div className="track" aria-hidden="true">
            <span className={r.net < 0 ? "neg" : undefined} style={{ width: (Math.abs(r.net) / scale) * 100 + "%" }} />
          </div>
          <dl className="statGrid">
            {(
              [
                ["Trades", String(r.trades), null],
                ["Win %", percent(r.winRate), null],
                ["Average", signed(r.avg), r.avg],
                ["Profit factor", ratio(r.profitFactor), null],
                ["Best", signed(r.best), r.best],
                ["Worst", signed(r.worst), r.worst],
              ] as const
            ).map(([k, v, sign]) => (
              <div key={k}>
                <dt className="label">{k}</dt>
                <dd className={sign === null ? undefined : tone(sign)}>{v}</dd>
              </div>
            ))}
          </dl>
        </Link>
      ))}
    </div>
  );
}
