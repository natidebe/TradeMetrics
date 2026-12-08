"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { inRange, kpis, processOutcome } from "@/core/calc";
import { db, type LocalReview, type ReviewAction } from "@/lib/offline/db";
import { localSaveReview } from "@/lib/offline/repo";
import { syncNow } from "@/lib/offline/sync";
import { useJournal, useOnline } from "@/lib/offline/hooks";
import { parseReviewPeriod, monthLabel, type ReviewPeriod } from "@/lib/period";
import { deviceDate, percent, shortDate, signed, tone } from "@/lib/format";
import { message, tradesHref } from "@/lib/schemas";
import { PageHeader, FirstSync } from "../PageHeader";
import { Icon } from "../Icons";
import { showToast } from "../Toast";

export function ReviewView() {
  const journal = useJournal();
  const online = useOnline();
  const params = useSearchParams();
  if (!journal?.loaded)
    return (
      <>
        <PageHeader title="Review" />
        <FirstSync online={online} />
      </>
    );
  const period = parseReviewPeriod(params.get("w"), params.get("m"), deviceDate());
  const review = journal.reviews.find((r) => r.period === period.period && r.period_start === period.start);
  const trades = inRange(journal.trades, period.from, period.to);
  const k = kpis(trades, journal.threshold);
  const [followed, broke] = processOutcome(trades, journal.threshold);
  const past = [...journal.reviews].sort((a, b) => b.period_start.localeCompare(a.period_start) || a.period.localeCompare(b.period));

  return (
    <>
      <PageHeader title="Review" />
      <div className="period" role="navigation" aria-label="Review period">
        <div className="segmented">
          <Link href={"/review?w=" + period.start} aria-current={period.period === "week" ? "true" : undefined}>
            Week
          </Link>
          <Link href={"/review?m=" + period.start.slice(0, 7)} aria-current={period.period === "month" ? "true" : undefined}>
            Month
          </Link>
        </div>
        <div className="periodStep">
          <Link href={"/review?" + period.prev} aria-label={"Previous " + period.period}>
            <Icon name="left" />
          </Link>
          <strong aria-live="polite">{period.label}</strong>
          <Link href={"/review?" + period.next} aria-label={"Next " + period.period}>
            <Icon name="right" />
          </Link>
        </div>
      </div>

      <div className="stack">
        <section className="card">
          <div className="cardHead">
            <h2>{period.period === "week" ? "This week" : "This month"} in numbers</h2>
            <Link href={tradesHref({ from: period.from, to: period.to })}>Trades</Link>
          </div>
          {k.trades === 0 ? (
            <p className="muted">No trades in this period. You can still write a reflection.</p>
          ) : (
            <dl className="statRows">
              <div>
                <dt className="label">Trades</dt>
                <dd>{k.trades}</dd>
              </div>
              <div>
                <dt className="label">Net</dt>
                <dd className={tone(k.net)}>{signed(k.net)}</dd>
              </div>
              <div>
                <dt className="label">Win % · trade</dt>
                <dd>{percent(k.winRate)}</dd>
              </div>
              <div>
                <dt className="label">Max drawdown</dt>
                <dd className={tone(-k.maxDrawdown)}>{signed(-k.maxDrawdown)}</dd>
              </div>
              <div>
                <dt className="label">Followed the plan</dt>
                <dd>
                  {followed.trades} of {followed.trades + broke.trades} rated
                </dd>
              </div>
            </dl>
          )}
        </section>

        <Editor key={period.period + period.start} period={period} review={review} />

        <section className="card">
          <h2 style={{ marginBottom: 8 }}>Past reviews</h2>
          {past.length === 0 ? (
            <p className="muted">None yet. Write your first one above and it will be listed here.</p>
          ) : (
            <ul className="tradeRows">
              {past.map((r) => (
                <li key={r.id}>
                  <Link className="menuRow" href={"/review?" + (r.period === "week" ? "w=" : "m=") + (r.period === "week" ? r.period_start : r.period_start.slice(0, 7))}>
                    <span>
                      <b>{r.period === "week" ? "Week of " + shortDate(r.period_start) + " " + r.period_start.slice(0, 4) : monthLabel(r.period_start.slice(0, 7))}</b>
                      <small>
                        {r.actions.filter((a) => a.done).length}/{r.actions.length} actions done
                        {r.sync !== "synced" ? (r.sync === "failed" ? " · not saved to cloud" : " · pending sync") : ""}
                      </small>
                    </span>
                    <Icon name="right" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function Editor({ period, review }: { period: ReviewPeriod; review?: LocalReview }) {
  const [reflection, setReflection] = useState(review?.reflection ?? "");
  const [actions, setActions] = useState<ReviewAction[]>(review?.actions ?? []);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = reflection !== (review?.reflection ?? "") || JSON.stringify(actions) !== JSON.stringify(review?.actions ?? []);

  async function save(next = actions) {
    setBusy(true);
    setError(null);
    try {
      await localSaveReview(db(), { period: period.period, period_start: period.start, reflection, actions: next });
      void syncNow();
      showToast(navigator.onLine ? "Review saved." : "Review saved on this device. It will sync when you are online.", undefined, 4);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function add() {
    const value = text.trim();
    if (!value) return;
    if (value.length > 200) return setError("An action item is at most 200 characters.");
    if (actions.length >= 50) return setError("A review can hold up to 50 action items.");
    setActions([...actions, { text: value, done: false }]);
    setText("");
  }

  return (
    <section className="card stack">
      <label className="field">
        Reflection <span className="hint">· what went well, what to change</span>
        <textarea
          value={reflection}
          maxLength={8000}
          rows={6}
          placeholder="Did you follow your plan? Which trades would you take again?"
          onChange={(e) => setReflection(e.target.value)}
        />
        <span className="counter">{reflection.length} / 8000</span>
      </label>

      <div className="field">
        <label htmlFor="action">Action items</label>
        {actions.length > 0 && (
          <ul className="checklist" style={{ padding: 0 }}>
            {actions.map((a, i) => (
              <li key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <label style={{ flex: 1 }}>
                  <input
                    type="checkbox"
                    checked={a.done}
                    onChange={() => setActions(actions.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                  />
                  <span style={a.done ? { textDecoration: "line-through", color: "var(--muted)" } : undefined}>{a.text}</span>
                </label>
                <button type="button" className="iconButton" aria-label={`Remove action: ${a.text}`} onClick={() => setActions(actions.filter((_, j) => j !== i))}>
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="inlineForm">
          <input
            id="action"
            value={text}
            maxLength={200}
            placeholder="e.g. Stop after two losses in a row"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            style={{ flex: 1 }}
          />
          <button type="button" className="outline" disabled={!text.trim()} onClick={add}>
            Add
          </button>
        </div>
      </div>

      {error && (
        <p className="errorBox" role="alert">
          {error}
        </p>
      )}
      {review?.sync === "failed" && review.error && (
        <p className="errorBox" role="alert">
          The cloud rejected this review: {review.error}
        </p>
      )}
      <div className="actions">
        <button disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? "Saving…" : dirty ? "Save review" : review ? "Saved" : "Save review"}
        </button>
      </div>
    </section>
  );
}
