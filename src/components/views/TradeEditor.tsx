"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { outcome, sortTrades } from "@/core/calc";
import { tiltWarnings, tradeWarnings } from "@/core/warnings";
import {
  db,
  getMeta,
  setMeta,
  type LocalTrade,
  type LookupKind,
  type Slot,
} from "@/lib/offline/db";
import {
  attachImage,
  localDeleteTrade,
  localSaveTrade,
} from "@/lib/offline/repo";
import { syncNow } from "@/lib/offline/sync";
import { useJournal, useOnline } from "@/lib/offline/hooks";
import { compressImage } from "@/lib/images";
import { message, tag as tagSchema } from "@/lib/schemas";
import { deviceDate, signed } from "@/lib/format";
import { FirstSync } from "../PageHeader";
import { Icon } from "../Icons";
import { showToast } from "../Toast";
import { PreviewDialog, useShotSrc } from "../Screenshots";

const BADGE = { win: "Win", loss: "Loss", breakeven: "BE" };
type Last = { symbol?: string; session?: string };
type LabelKind = Exclude<LookupKind, "checklist">;

/** Reads the trade id from the address bar, so a cached edit shell works for any trade offline. */
function useTradeId(editing: boolean) {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (editing) setId(window.location.pathname.split("/").pop() ?? null);
  }, [editing]);
  return id;
}

export function TradeEditor({ editing }: { editing: boolean }) {
  const journal = useJournal();
  const online = useOnline();
  const id = useTradeId(editing);
  const trade =
    editing && id
      ? journal?.rows.find((r) => r.id === id && r.deleted_at === null)
      : undefined;
  if (!journal?.loaded || (editing && !id))
    return (
      <>
        <Head title={editing ? "Edit trade" : "Add trade"} />
        <FirstSync online={online} />
      </>
    );
  if (editing && !trade)
    return (
      <>
        <Head title="Edit trade" />
        <div className="empty">
          <h2>Trade not found</h2>
          <p>It may have been deleted, or this device has not synced it yet.</p>
          <div className="actions">
            <Link className="button" href="/trades">
              Back to trades
            </Link>
          </div>
        </div>
      </>
    );
  return <Form key={trade?.id ?? "new"} trade={trade} journal={journal} />;
}

function Head({ title }: { title: string }) {
  return (
    <header className="formHead">
      <Link href="/trades" aria-label="Close">
        <Icon name="close" />
      </Link>
      <h1 style={{ fontSize: 20 }}>{title}</h1>
      <span />
    </header>
  );
}

function Form({
  trade,
  journal,
}: {
  trade?: LocalTrade;
  journal: NonNullable<ReturnType<typeof useJournal>>;
}) {
  const router = useRouter();
  const { threshold, lookups } = journal;
  const [symbol, setSymbol] = useState(trade?.symbol ?? "");
  const [sign, setSign] = useState<1 | -1>(
    trade && trade.result_pct < 0 ? -1 : 1,
  );
  const [amount, setAmount] = useState(
    trade ? String(Math.abs(trade.result_pct)) : "",
  );
  const [labels, setLabels] = useState<Record<LabelKind, string | null>>({
    sessions: trade?.session_id ?? null,
    setups: trade?.setup_id ?? null,
    emotions: trade?.emotion_id ?? null,
  });
  const [date, setDate] = useState(trade?.trade_date ?? "");
  const [note, setNote] = useState(trade?.note ?? "");
  const [tags, setTags] = useState<string[]>(trade?.tags ?? []);
  const [tagText, setTagText] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [shots, setShots] = useState<Partial<Record<Slot, Blob>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, arm] = useState(false);

  // Load the trades list now, so returning to it after saving works offline.
  useEffect(() => router.prefetch("/trades"), [router]);

  // New trades: today in the device time zone, last symbol and session.
  useEffect(() => {
    if (trade) return;
    setDate(deviceDate());
    void getMeta<Last>(db(), "last").then((last) => {
      if (last?.symbol) setSymbol(last.symbol);
      if (
        last?.session &&
        lookups.some((l) => l.id === last.session && !l.archived_at)
      )
        setLabels((v) => ({ ...v, sessions: last.session! }));
    });
  }, [trade, lookups]);

  const recentSymbols = useMemo(
    () =>
      [
        ...new Set(
          sortTrades(journal.trades)
            .reverse()
            .map((t) => t.symbol),
        ),
      ].slice(0, 8),
    [journal.trades],
  );
  const value = amount.trim() === "" ? null : sign * Number(amount);
  const result =
    value === null || Number.isNaN(value) ? null : outcome(value, threshold);
  const recentTags = useMemo(
    () =>
      [
        ...new Set(
          sortTrades(journal.trades)
            .reverse()
            .flatMap((t) => t.tags),
        ),
      ].slice(0, 12),
    [journal.trades],
  );
  const checklist = lookups.filter(
    (l) => l.kind === "checklist" && !l.archived_at,
  );
  // Advisory only. Tilt rules look ahead to the next trade, so they apply to new trades.
  const warnings = date
    ? [
        ...(trade
          ? []
          : tiltWarnings(journal.trades, date, journal.tilt, threshold)),
        ...tradeWarnings(
          { date, pct: value !== null && !Number.isNaN(value) ? value : null },
          deviceDate(),
        ),
      ]
    : [];

  function addTag(raw: string) {
    const parsed = tagSchema.safeParse(raw.replace(/^#/, ""));
    if (!parsed.success) return setError("A tag is 1 to 30 characters.");
    if (tags.length >= 20) return setError("A trade can have up to 20 tags.");
    setError(null);
    setTags((v) => (v.includes(parsed.data) ? v : [...v, parsed.data]));
    setTagText("");
  }

  async function save(form: HTMLFormElement, again = false) {
    const data = new FormData(form);
    setBusy(true);
    setError(null);
    try {
      const plan = data.get("plan_followed");
      const saved = await localSaveTrade(
        db(),
        {
          trade_date: date,
          symbol,
          direction: data.get("direction"),
          result_pct: value ?? NaN,
          session_id: labels.sessions,
          setup_id: labels.setups,
          emotion_id: labels.emotions,
          plan_followed: plan === "yes" ? true : plan === "no" ? false : null,
          note: note.trim() ? note : null,
          tags,
        },
        trade?.id ?? null,
      );
      for (const [slot, blob] of Object.entries(shots) as [Slot, Blob][])
        await attachImage(db(), saved.id, slot, blob);
      if (!trade)
        await setMeta(db(), "last", {
          symbol: saved.symbol,
          session: labels.sessions,
        });
      void syncNow();
      showToast(
        navigator.onLine
          ? "Trade saved."
          : "Trade saved on this device. It will sync when you are online.",
      );
      if (again) {
        setAmount("");
        setSign(1);
        setNote("");
        setShots({});
        setTags([]);
        setTicked(new Set());
        setLabels((v) => ({ ...v, setups: null, emotions: null }));
        window.scrollTo({ top: 0 });
      } else router.push("/trades");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!trade) return;
    setBusy(true);
    try {
      await localDeleteTrade(db(), trade.id, false);
      void syncNow();
      showToast("Trade deleted", {
        label: "Undo",
        run: () =>
          void localDeleteTrade(db(), trade.id, true).then(() => syncNow()),
      });
      router.push("/trades");
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  const chipGroup = (kind: LabelKind, title: string, hint?: string) => {
    const options = lookups.filter(
      (l) => l.kind === kind && (!l.archived_at || l.id === labels[kind]),
    );
    return (
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend>
          {title}
          {hint && <span className="hint"> · {hint}</span>}
        </legend>
        <div className="chipGroup">
          {options.length === 0 && (
            <small>Add {title.toLowerCase()} names in Settings.</small>
          )}
          {options.map((l) => (
            <button
              key={l.id}
              type="button"
              className="chip"
              aria-pressed={labels[kind] === l.id}
              onClick={() =>
                setLabels((v) => ({
                  ...v,
                  [kind]: v[kind] === l.id ? null : l.id,
                }))
              }
            >
              {labels[kind] === l.id && <Icon name="check" />}
              {l.name}
            </button>
          ))}
        </div>
      </fieldset>
    );
  };

  return (
    <form
      className="formPage"
      noValidate
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        void save(e.currentTarget);
      }}
    >
      <Head title={trade ? "Edit trade" : "Add trade"} />
      {!trade && checklist.length > 0 && (
        <details className="card checklist" open>
          <summary>
            Pre-trade checklist{" "}
            <span className="hint mono">
              · {ticked.size}/{checklist.length}
            </span>
          </summary>
          <ul>
            {checklist.map((item) => (
              <li key={item.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={ticked.has(item.id)}
                    onChange={() =>
                      setTicked((v) => {
                        const next = new Set(v);
                        if (!next.delete(item.id)) next.add(item.id);
                        return next;
                      })
                    }
                  />
                  {item.name}
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="field">
        <label htmlFor="symbol">
          Symbol <span className="hint">· required</span>
        </label>
        <input
          id="symbol"
          className="symbolInput"
          name="symbol"
          required
          maxLength={20}
          autoCapitalize="characters"
          autoComplete="off"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.toUpperCase())}
        />
      </div>
      {recentSymbols.length > 0 && (
        <div
          className="chipGroup scrollX"
          aria-label="Recent symbols"
          style={{ marginTop: -10 }}
        >
          {recentSymbols.map((s) => (
            <button
              key={s}
              type="button"
              className="chip mono"
              aria-pressed={symbol === s}
              onClick={() => setSymbol(s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend>Direction</legend>
        <div className="directionToggle">
          {(["long", "short"] as const).map((d) => (
            <label key={d} className={d}>
              <input
                type="radio"
                name="direction"
                value={d}
                required
                defaultChecked={trade?.direction === d}
              />
              <Icon name={d === "long" ? "up" : "down"} />
              {d === "long" ? "Long" : "Short"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor="result">
          Result (%) <span className="hint">· required</span>
        </label>
        <div className={"resultBox " + (result ?? "")}>
          <button
            type="button"
            className="signButton"
            aria-label={
              sign === 1
                ? "Positive result. Switch to negative"
                : "Negative result. Switch to positive"
            }
            onClick={() => setSign(sign === 1 ? -1 : 1)}
          >
            {sign === 1 ? "+" : "−"}
          </button>
          <input
            id="result"
            inputMode="decimal"
            autoComplete="off"
            required
            placeholder="0.00"
            value={amount}
            onChange={(e) => {
              const raw = e.target.value.replace(",", ".");
              if (raw.startsWith("-")) setSign(-1);
              if (raw.startsWith("+")) setSign(1);
              setAmount(raw.replace(/^[+-]/, ""));
            }}
          />
          <span className="pct">%</span>
          {result && (
            <output className={"badge " + result} aria-live="polite">
              {BADGE[result]}
            </output>
          )}
        </div>
        <small style={{ display: "block", marginTop: 6 }}>
          Win &gt; {signed(threshold)} · Loss &lt; {signed(-threshold)} · else
          Breakeven
        </small>
      </div>

      {chipGroup("sessions", "Session", "remembered")}
      {chipGroup("setups", "Setup")}
      {chipGroup("emotions", "Emotion")}

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend>Followed the plan?</legend>
        <div className="segmented" style={{ marginTop: 6 }}>
          {(
            [
              ["yes", "Yes"],
              ["no", "No"],
              ["", "Not rated"],
            ] as const
          ).map(([v, text]) => (
            <label
              key={text}
              style={{ position: "relative", cursor: "pointer" }}
            >
              <input
                type="radio"
                name="plan_followed"
                value={v}
                defaultChecked={
                  (trade?.plan_followed == null
                    ? ""
                    : trade.plan_followed
                      ? "yes"
                      : "no") === v
                }
              />
              {text}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor="tag">
          Tags <span className="hint">· optional</span>
        </label>
        <div className="inlineForm">
          <input
            id="tag"
            value={tagText}
            maxLength={30}
            autoComplete="off"
            placeholder="e.g. A+ setup"
            enterKeyHint="done"
            onChange={(e) => setTagText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                if (tagText.trim()) addTag(tagText);
              }
            }}
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="outline"
            disabled={!tagText.trim()}
            onClick={() => addTag(tagText)}
          >
            Add tag
          </button>
        </div>
        {(tags.length > 0 || recentTags.length > 0) && (
          <div className="chipGroup" style={{ marginTop: 8 }} aria-label="Tags">
            {tags.map((t) => (
              <button
                key={t}
                type="button"
                className="chip"
                aria-pressed="true"
                aria-label={`Remove tag ${t}`}
                onClick={() => setTags((v) => v.filter((x) => x !== t))}
              >
                <Icon name="check" />#{t}
              </button>
            ))}
            {recentTags
              .filter((t) => !tags.includes(t))
              .map((t) => (
                <button
                  key={t}
                  type="button"
                  className="chip"
                  aria-pressed="false"
                  onClick={() => addTag(t)}
                >
                  #{t}
                </button>
              ))}
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor="date">
          Date <span className="hint">· {trade ? "trade day" : "today"}</span>
        </label>
        <input
          id="date"
          className="mono"
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="note">
          Note <span className="hint">· optional</span>
        </label>
        <textarea
          id="note"
          maxLength={4000}
          value={note}
          placeholder="What did you see? What would you repeat?"
          onChange={(e) => setNote(e.target.value)}
        />
        <span className="counter" aria-hidden="true">
          {note.length} / 4000
        </span>
      </div>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend>
          Screenshots <span className="hint">· optional</span>
        </legend>
        <div className="shots">
          {(["before", "after"] as const).map((slot) => (
            <Shot
              key={slot}
              slot={slot}
              tradeId={trade?.id}
              path={trade?.[`${slot}_path`] ?? null}
              pending={shots[slot]}
              onPick={async (file) => {
                try {
                  const blob = await compressImage(file);
                  setShots((v) => ({ ...v, [slot]: blob }));
                } catch (e) {
                  setError(message(e));
                }
              }}
            />
          ))}
        </div>
      </fieldset>

      {warnings.length > 0 && (
        <div className="warnBox" role="status">
          <b>Before you save</b>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {warnings.map((w) => (
              <li key={w.rule}>{w.text}</li>
            ))}
          </ul>
          <small>Advisory only. You can still save.</small>
        </div>
      )}
      {error && (
        <p className="errorBox" role="alert">
          {error}
        </p>
      )}
      {trade?.sync === "failed" && trade.error && (
        <p className="errorBox" role="alert">
          The cloud rejected the last change: {trade.error}. Fix it and save
          again.
        </p>
      )}

      {trade && (
        <div className="actions">
          {armed ? (
            <span
              className="actions"
              style={{
                padding: 4,
                border: "1px solid var(--line)",
                borderRadius: 8,
              }}
            >
              <button
                type="button"
                className="outline"
                onClick={() => arm(false)}
              >
                Keep
              </button>
              <button
                type="button"
                className="destructive solid"
                disabled={busy}
                onClick={() => void remove()}
              >
                Yes, delete
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="destructive"
              onClick={() => arm(true)}
            >
              Delete trade
            </button>
          )}
        </div>
      )}

      <div className="saveBar">
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save trade"}
        </button>
        {!trade && (
          <button
            type="button"
            className="outline"
            disabled={busy}
            onClick={(e) => {
              const form = e.currentTarget.form;
              if (form?.reportValidity()) void save(form, true);
            }}
          >
            Save + new
          </button>
        )}
      </div>
    </form>
  );
}

function Shot({
  slot,
  tradeId,
  path,
  pending,
  onPick,
}: {
  slot: Slot;
  tradeId?: string;
  path: string | null;
  pending?: Blob;
  onPick: (file: File) => void;
}) {
  const { src, local, onError } = useShotSrc(tradeId, slot, path, pending);
  const [viewing, setViewing] = useState(false);
  const title = slot === "before" ? "Before" : "After";
  return (
    <div className="shotWrap">
      <label className="shot">
        {src ? (
          <img src={src} alt={`${title} screenshot`} onError={onError} />
        ) : (
          <span>
            <Icon name="image" />
            <br />
            {path
              ? "Saved in the cloud. Shows when online."
              : `Add ${title.toLowerCase()} screenshot`}
          </span>
        )}
        <span className="caption">
          {title}
          {local && !path ? " · not uploaded" : ""}
        </span>
        <input
          type="file"
          accept="image/*"
          aria-label={`Choose ${title.toLowerCase()} screenshot`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onPick(file);
            e.target.value = "";
          }}
        />
      </label>
      {src && (
        <button
          type="button"
          className="shotView"
          onClick={() => setViewing(true)}
          aria-label={`View ${title.toLowerCase()} screenshot full size`}
        >
          <Icon name="search" /> View
        </button>
      )}
      {viewing && src && (
        <PreviewDialog
          title={title + " screenshot"}
          onClose={() => setViewing(false)}
        >
          <figure>
            <img src={src} alt={`${title} screenshot`} />
          </figure>
        </PreviewDialog>
      )}
    </div>
  );
}
