import Link from "next/link";
import { z } from "zod";
import { journal } from "@/lib/supabase/server";
import { checked, listTrades } from "@/lib/data";
import { signed } from "@/lib/format";
import { TradeList } from "@/components/TradeList";
const ratio = z.number().nullable();
const schema = z.object({
  total_trades: z.number(),
  win_rate: ratio,
  day_win_rate: ratio,
  net_pct: z.number(),
  expectancy: ratio,
  profit_factor: ratio,
  avg_win: ratio,
  avg_loss: ratio,
  max_drawdown: z.number(),
  max_win_streak: z.number(),
  max_loss_streak: z.number(),
  best_session: z.string().nullable(),
  days_traded: z.number(),
});
export default async function Dashboard() {
  const { db } = await journal();
  const [data, recent] = await Promise.all([
    db.rpc("dashboard_kpis").single(),
    listTrades("", 1, 5),
  ]);
  const k = schema.parse(checked(data));
  const rate = (n: number | null) =>
    n === null ? "—" : (n * 100).toFixed(2) + "%";
  const tiles = [
    ["Total trades", k.total_trades],
    ["Win rate by trade", rate(k.win_rate)],
    ["Win rate by day", rate(k.day_win_rate)],
    ["Expectancy", signed(k.expectancy)],
    ["Profit factor", k.profit_factor?.toFixed(2) ?? "—"],
    ["Average win", signed(k.avg_win)],
    ["Average loss", signed(k.avg_loss)],
    ["Max drawdown", k.max_drawdown.toFixed(2) + "%"],
    ["Longest win streak", k.max_win_streak],
    ["Longest loss streak", k.max_loss_streak],
    ["Best session", k.best_session ?? "—"],
    ["Days traded", k.days_traded],
  ];
  return (
    <>
      <header>
        <h1>Dashboard</h1>
      </header>
      <section className="hero">
        <div>
          <span>All-time net return</span>
          <strong
            className={
              k.net_pct < 0 ? "netLoss" : k.net_pct > 0 ? "netGain" : "netFlat"
            }
          >
            {signed(k.net_pct)}
          </strong>
        </div>
      </section>
      <dl className="tiles">
        {tiles.map(([title, value]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd
              className={
                typeof value === "string" && value.startsWith("-")
                  ? "danger"
                  : typeof value === "string" &&
                      value.startsWith("+") &&
                      value !== "+0.00%"
                    ? "gain"
                    : undefined
              }
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <section className="panel">
        <div className="sectionTitle">
          <h2>Recent trades</h2>
          <Link href="/trades">View all</Link>
        </div>
        {recent.rows.length ? (
          <TradeList rows={recent.rows} />
        ) : (
          <p>
            <Link href="/trades/new">Log your first trade</Link> or{" "}
            <Link href="/import">import your workbook</Link> to see your
            performance.
          </p>
        )}
      </section>
    </>
  );
}
