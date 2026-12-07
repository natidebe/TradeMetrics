"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PeriodTotal } from "@/core/types";
import { signed, tone } from "@/lib/format";

/** Net result per week or month, with the same numbers as a table. */
export function PeriodBars({
  rows,
  caption,
}: {
  rows: (PeriodTotal & { label: string })[];
  caption: string;
}) {
  if (!rows.length)
    return <p>No trades in this period. Add a trade to see totals here.</p>;
  return (
    <>
      <div className="chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid className="grid" vertical={false} />
            <XAxis dataKey="label" tickLine={false} />
            <YAxis tickFormatter={(v: number) => v + "%"} tickLine={false} />
            <ReferenceLine y={0} className="zeroLine" />
            <Tooltip
              cursor={{ fillOpacity: 0.1 }}
              contentStyle={{
                background: "var(--card)",
                border: "1px solid var(--line)",
                borderRadius: 8,
                color: "var(--text)",
              }}
              formatter={(v: unknown) => signed(Number(v))}
            />
            <Bar dataKey="net" name="Net" isAnimationActive={false}>
              {rows.map((r) => (
                <Cell key={r.start} className={"bar-" + tone(r.net)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="scroll">
        <table>
          <caption className="srOnly">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">{caption}</th>
              <th scope="col">Trades</th>
              <th scope="col">Wins</th>
              <th scope="col">Net</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.start}>
                <th scope="row">{r.label}</th>
                <td>{r.trades}</td>
                <td>{r.wins}</td>
                <td className={tone(r.net)}>{signed(r.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
