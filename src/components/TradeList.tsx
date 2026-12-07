import Link from "next/link";
import type { Fact } from "@/lib/data";
import { signed } from "@/lib/format";
export function TradeList({ rows }: { rows: Fact[] }) {
  return (
    <ul className="tradeList">
      {rows.map((t) => (
        <li key={t.id}>
          <Link href={"/trades/" + t.id}>
            <span>
              <strong>{t.symbol}</strong>{" "}
              <span className="direction">{t.direction}</span>
              <small>
                {[t.trade_date, t.session_name, t.setup_name, t.emotion_name]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <b
              className={
                t.result_pct > 0
                  ? "gain"
                  : t.result_pct < 0
                    ? "danger"
                    : "muted"
              }
            >
              {signed(t.result_pct)}
            </b>
          </Link>
        </li>
      ))}
    </ul>
  );
}
