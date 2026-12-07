import Link from "next/link";
import type { CalendarWeek } from "@/core/types";
import { signed, shortDate } from "@/lib/format";
import { tradesHref } from "@/lib/schemas";

const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const cellTone = (n: number) => (n > 0 ? "gain" : n < 0 ? "loss" : "flat");
const count = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;

/** Monday-first month grid. Weekend columns appear only when they hold a trade. */
export function CalendarGrid({ weeks, label }: { weeks: CalendarWeek[]; label: string }) {
  const weekend = weeks.some((w) => w.days.slice(5).some((d) => d.trades > 0));
  const columns = weekend ? 7 : 5;
  return (
    <div className="scroll">
      <table className="calendar">
        <caption className="srOnly">{label}: net result and trade count per day, with weekly totals</caption>
        <thead>
          <tr>
            {NAMES.slice(0, columns).map((n) => (
              <th key={n} scope="col">
                {n.toUpperCase()}
              </th>
            ))}
            <th scope="col" className="weekCol">
              WEEK
            </th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={w.start}>
              {w.days.slice(0, columns).map((d) => (
                <td key={d.date}>
                  {d.inMonth &&
                    (d.trades > 0 ? (
                      <Link
                        className={"calCell " + cellTone(d.net)}
                        href={tradesHref({ from: d.date, to: d.date })}
                        aria-label={`${shortDate(d.date)}: ${signed(d.net)}, ${count(d.trades)}`}
                      >
                        <span className="d">{Number(d.date.slice(8))}</span>
                        <b className={cellTone(d.net)}>{signed(d.net)}</b>
                        <small>{count(d.trades)}</small>
                      </Link>
                    ) : (
                      <span className="calCell">
                        <span className="d">{Number(d.date.slice(8))}</span>
                      </span>
                    ))}
                </td>
              ))}
              <td>
                <span className="calCell week">
                  <span className="d">W{i + 1}</span>
                  {w.trades > 0 && (
                    <>
                      <b className={cellTone(w.net)}>{signed(w.net)}</b>
                      <small>{count(w.trades)}</small>
                    </>
                  )}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
