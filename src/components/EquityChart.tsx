"use client";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EquityPoint, Mode } from "@/core/types";
import { signed } from "@/lib/format";

type Series = { points: EquityPoint[]; maxDrawdown: number };

const tooltip = {
  contentStyle: {
    background: "var(--card)",
    border: "1px solid var(--line)",
    borderRadius: 8,
    color: "var(--text)",
  },
  labelFormatter: (n: unknown) => "Trade " + String(n),
  formatter: (v: unknown) => signed(Number(v)),
};

/** Equity and drawdown by trade, additive by default, with a data table. */
export function EquityChart({ additive, compounded }: Record<Mode, Series>) {
  const [mode, setMode] = useState<Mode>("additive");
  const { points, maxDrawdown } = mode === "additive" ? additive : compounded;
  if (!points.length)
    return <p>No trades in this period. Add a trade to start your equity curve.</p>;
  const last = points[points.length - 1];
  const data = points.map((p) => ({ ...p, dd: -p.drawdown }));
  return (
    <>
      <div className="segmented" role="group" aria-label="Return calculation">
        {(["additive", "compounded"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
          >
            {m === "additive" ? "Additive" : "Compounded"}
          </button>
        ))}
      </div>
      <p className="summary">
        After {points.length} {points.length === 1 ? "trade" : "trades"} the{" "}
        {mode} return is <b>{signed(last.cum)}</b>, the peak was{" "}
        <b>{signed(last.peak)}</b> and the largest drawdown was{" "}
        <b>{signed(-maxDrawdown)}</b>.
      </p>
      <div className="chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid className="grid" vertical={false} />
            <XAxis dataKey="n" tickLine={false} />
            <YAxis tickFormatter={(v: number) => v + "%"} tickLine={false} />
            <Tooltip {...tooltip} />
            <Line
              className="equityLine"
              type="monotone"
              dataKey="cum"
              name="Return"
              dot={false}
              strokeWidth={2}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <ResponsiveContainer width="100%" height={110}>
          <AreaChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid className="grid" vertical={false} />
            <XAxis dataKey="n" tickLine={false} />
            <YAxis tickFormatter={(v: number) => v + "%"} tickLine={false} />
            <Tooltip {...tooltip} />
            <Area
              className="drawdownArea"
              type="monotone"
              dataKey="dd"
              name="Drawdown"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>Show equity as a table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Date</th>
                <th scope="col">Symbol</th>
                <th scope="col">Result</th>
                <th scope="col">Return</th>
                <th scope="col">Drawdown</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.n}>
                  <td>{p.n}</td>
                  <td>{p.date}</td>
                  <td>{p.symbol}</td>
                  <td>{signed(p.pct)}</td>
                  <td>{signed(p.cum)}</td>
                  <td>{signed(-p.drawdown)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
