import Link from "next/link";
import { outcome } from "@/core/calc";
import type { Trade } from "@/core/types";
import type { SyncState } from "@/lib/offline/db";
import { shortDate, signed, tone } from "@/lib/format";
import { Icon } from "./Icons";
import { ShotThumb, type ShotRef } from "./Screenshots";

const OUTCOME = { win: "Win", loss: "Loss", breakeven: "BE" };

export function TradeRow({
  t,
  threshold,
  sync,
  shots,
  showDate = true,
}: {
  t: Trade;
  threshold: number;
  sync?: SyncState;
  shots?: ShotRef[];
  showDate?: boolean;
}) {
  const result = outcome(t.pct, threshold);
  const meta = [
    showDate ? shortDate(t.date) : null,
    t.session,
    t.setup,
    showDate ? null : t.emotion,
    showDate || t.plan === null ? null : t.plan ? "Plan ✓" : "Plan ✗",
    ...(showDate ? [] : t.tags.map((tag) => "#" + tag)),
  ].filter(Boolean);
  return (
    <div className="tradeItem">
      <Link className="tradeRow" href={"/trades/" + t.id}>
        <span className={"dirIcon " + t.direction}>
          <Icon name={t.direction === "long" ? "up" : "down"} />
        </span>
        <span className="main">
          <span className="sym">{t.symbol}</span>
          <span className={"dir " + t.direction}>
            {t.direction === "long" ? "Long" : "Short"}
          </span>
          <span className="meta">{meta.join(" · ") || "No labels"}</span>
        </span>
        <span className="res">
          <span className={tone(t.pct)}>{signed(t.pct)}</span>
          <span className={"badge " + result}>{OUTCOME[result]}</span>
          {sync && sync !== "synced" && (
            <span className={"syncMark " + sync}>
              {sync === "failed" ? "Not saved" : "Pending"}
            </span>
          )}
        </span>
      </Link>
      {shots && (
        <ShotThumb
          shots={shots}
          title={`${t.symbol} ${t.direction === "long" ? "Long" : "Short"}, ${shortDate(t.date)}`}
        />
      )}
    </div>
  );
}

export function TradeList({
  trades,
  threshold,
  sync,
  shots,
}: {
  trades: Trade[];
  threshold: number;
  sync?: Map<string, SyncState>;
  shots?: Map<string, ShotRef[]>;
}) {
  return (
    <ul className="tradeRows">
      {trades.map((t) => (
        <li key={t.id}>
          <TradeRow
            t={t}
            threshold={threshold}
            sync={sync?.get(t.id)}
            shots={shots?.get(t.id)}
          />
        </li>
      ))}
    </ul>
  );
}
