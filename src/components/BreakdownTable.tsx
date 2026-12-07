import Link from "next/link";
import { SMALL_SAMPLE } from "@/core/calc";
import type { BreakdownRow } from "@/core/types";
import { NONE, tradesHref, type Filters } from "@/lib/schemas";
import { percent, ratio, signed, tone } from "@/lib/format";

type FilterKey = "session" | "setup" | "emotion" | "symbol" | "direction" | "weekday" | "plan";

/** Breakdown rows with drill-down links to the filtered trades list. */
export function BreakdownTable({
  rows,
  filter,
  caption,
  range,
}: {
  rows: BreakdownRow[];
  filter: FilterKey;
  caption: string;
  range: Pick<Filters, "from" | "to">;
}) {
  if (!rows.length)
    return (
      <p>
        No trades in this period. <Link href="/trades/new">Add a trade</Link> or pick
        another period.
      </p>
    );
  return (
    <div className="scroll">
      <table className="breakdown">
        <caption className="srOnly">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{caption}</th>
            <th scope="col">Trades</th>
            <th scope="col">Win %</th>
            <th scope="col">Net</th>
            <th scope="col">Average</th>
            <th scope="col">Profit factor</th>
            <th scope="col">Best</th>
            <th scope="col">Worst</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">
                <Link href={tradesHref({ ...range, [filter]: r.key ?? NONE })}>
                  {r.label}
                </Link>
                {r.trades < SMALL_SAMPLE && <span className="badge">small sample</span>}
              </th>
              <td>{r.trades}</td>
              <td>{percent(r.winRate)}</td>
              <td className={tone(r.net)}>{signed(r.net)}</td>
              <td className={tone(r.avg)}>{signed(r.avg)}</td>
              <td>{ratio(r.profitFactor)}</td>
              <td className={tone(r.best)}>{signed(r.best)}</td>
              <td className={tone(r.worst)}>{signed(r.worst)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
