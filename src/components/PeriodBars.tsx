import type { PeriodTotal } from "@/core/types";
import { signed, tone } from "@/lib/format";

/**
 * Net per week or month as horizontal bars. The bars are drawn with plain
 * elements, so the labels and values already read as a list for screen readers.
 */
export function PeriodBars({ rows, caption }: { rows: (PeriodTotal & { label: string })[]; caption: string }) {
  if (!rows.length) return <p className="muted">No trades in this period. Add a trade to see totals here.</p>;
  const scale = Math.max(...rows.map((r) => Math.abs(r.net))) || 1;
  return (
    <ul className="hbars" aria-label={caption}>
      {rows.map((r) => (
        <li className="hbar" key={r.start}>
          <span className="label mono">{r.label}</span>
          <span className="track" aria-hidden="true">
            <span className={r.net < 0 ? "neg" : undefined} style={{ width: (Math.abs(r.net) / scale) * 100 + "%" }} />
          </span>
          <b className={tone(r.net)}>
            {signed(r.net)}
            <span className="srOnly">
              {" "}
              over {r.trades} {r.trades === 1 ? "trade" : "trades"}
            </span>
          </b>
        </li>
      ))}
    </ul>
  );
}
