import Link from "next/link";
import type { ProcessRow } from "@/core/types";
import { NONE, tradesHref, type Filters } from "@/lib/schemas";
import { signed, tone } from "@/lib/format";

const NAMES: Record<ProcessRow["plan"], [string, string]> = {
  yes: ["Followed the plan", "yes"],
  no: ["Did not follow", "no"],
  unrated: ["Not rated", NONE],
};

/** Process versus outcome: plan rating against Win, Loss and Breakeven counts. */
export function ProcessTable({ rows, range }: { rows: ProcessRow[]; range: Pick<Filters, "from" | "to"> }) {
  const link = (plan: string, result?: "win" | "loss" | "breakeven") =>
    tradesHref({ ...range, plan: plan as Filters["plan"], result });
  const rated = rows[0].trades + rows[1].trades;
  return (
    <section className="card">
      <div className="cardHead">
        <h2>Process vs outcome</h2>
      </div>
      <p className="muted" style={{ marginBottom: 12 }}>
        A good process can still lose and a bad one can still win. Judge yourself on the first row.
        {rated === 0 && " Rate trades with “Followed the plan?” to fill this table."}
      </p>
      <div style={{ overflowX: "auto" }}>
        <table className="data">
          <caption className="srOnly">Trades by plan rating and outcome</caption>
          <thead>
            <tr>
              <th scope="col">Plan</th>
              <th scope="col">Trades</th>
              <th scope="col">Win</th>
              <th scope="col">Loss</th>
              <th scope="col">BE</th>
              <th scope="col">Net</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const [name, key] = NAMES[r.plan];
              return (
                <tr key={r.plan}>
                  <th scope="row" style={{ fontWeight: 500 }}>
                    <Link href={link(key)}>{name}</Link>
                  </th>
                  <td>{r.trades}</td>
                  <td>{r.wins ? <Link href={link(key, "win")}>{r.wins}</Link> : 0}</td>
                  <td>{r.losses ? <Link href={link(key, "loss")}>{r.losses}</Link> : 0}</td>
                  <td>{r.breakevens ? <Link href={link(key, "breakeven")}>{r.breakevens}</Link> : 0}</td>
                  <td className={tone(r.net)}>{signed(r.net)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
