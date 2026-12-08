"use client";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EquityPoint, Mode } from "@/core/types";
import { thinEquity } from "@/core/calc";
import { drawdown, signed, shortDate } from "@/lib/format";

type Series = { points: EquityPoint[]; maxDrawdown: number };
const day = (date: string) => shortDate(date).slice(4);
const tooltip = {
  contentStyle: {
    background: "var(--card)",
    border: "1px solid var(--line)",
    borderRadius: 8,
    color: "var(--text)",
    fontFamily: "var(--mono)",
    fontSize: 12,
  },
  labelFormatter: (n: unknown) => "Trade " + String(n),
  formatter: (v: unknown) => signed(Number(v)),
};

/** Equity and drawdown by trade, additive by default, with a text summary and table. */
export function EquityChart({ additive, compounded }: Record<Mode, Series>) {
  const [mode, setMode] = useState<Mode>("additive");
  const [table, setTable] = useState(false);
  const { points, maxDrawdown } = mode === "additive" ? additive : compounded;
  if (points.length < 2)
    return (
      <>
        <div className="cardHead">
          <h2>Equity &amp; drawdown</h2>
        </div>
        <p className="muted">
          {points.length
            ? `One trade so far (${signed(points[0].pct)}). The equity curve appears after 2 trades.`
            : "No trades in this period. Add a trade to start your equity curve."}
        </p>
      </>
    );
  const first = points[0];
  const last = points[points.length - 1];
  const deepest = points.find((p) => p.drawdown === maxDrawdown);
  // Long histories are thinned for drawing; the summary and table use every trade.
  const data = thinEquity(points).map((p) => ({ ...p, dd: -p.drawdown }));
  return (
    <>
      <div className="cardHead">
        <h2>Equity &amp; drawdown</h2>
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
      </div>
      <div className="chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart
            data={data}
            margin={{ top: 8, right: 8, bottom: 0, left: -18 }}
          >
            <CartesianGrid className="grid" vertical={false} />
            <XAxis dataKey="n" hide />
            <YAxis
              tickFormatter={(v: number) => v + "%"}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip {...tooltip} />
            <Area
              className="equityLine"
              type="linear"
              dataKey="cum"
              name="Return"
              baseValue="dataMin"
              isAnimationActive={false}
              activeDot={{ r: 4 }}
              dot={(props: { cx?: number; cy?: number; index?: number }) =>
                props.index === data.length - 1 ? (
                  <circle
                    key="last"
                    className="lastDot"
                    cx={props.cx}
                    cy={props.cy}
                    r={4}
                  />
                ) : (
                  <g key={props.index} />
                )
              }
            />
          </AreaChart>
        </ResponsiveContainer>
        <ResponsiveContainer width="100%" height={70}>
          <BarChart
            data={data}
            margin={{ top: 0, right: 8, bottom: 0, left: -18 }}
          >
            <XAxis dataKey="n" hide />
            <YAxis
              tickFormatter={() => "DD"}
              ticks={[0]}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip {...tooltip} />
            <Bar
              dataKey="dd"
              name="Drawdown"
              className="ddBar"
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details onToggle={(e) => setTable(e.currentTarget.open)}>
        <summary className="summary">
          Equity {last.cum >= first.cum ? "rose" : "fell"} from{" "}
          {signed(first.cum)} ({day(first.date)}) to {signed(last.cum)} (
          {day(last.date)}).{" "}
          {deepest && maxDrawdown > 0
            ? `Deepest drawdown ${drawdown(maxDrawdown)} on ${day(deepest.date)}. `
            : "No drawdown. "}
          <span className="inlineLink">View as table</span>
        </summary>
        {table && (
          <div className="scroll">
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Date</th>
                  <th scope="col">Symbol</th>
                  <th scope="col">Result</th>
                  <th scope="col">
                    {mode === "additive" ? "Equity" : "Compounded"}
                  </th>
                  <th scope="col">Drawdown</th>
                </tr>
              </thead>
              <tbody>
                {points.map((p) => (
                  <tr key={p.n}>
                    <td>{p.n}</td>
                    <td>{shortDate(p.date)}</td>
                    <td>{p.symbol}</td>
                    <td>{signed(p.pct)}</td>
                    <td>{signed(p.cum)}</td>
                    <td>{drawdown(p.drawdown)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </>
  );
}
