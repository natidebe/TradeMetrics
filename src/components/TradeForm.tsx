"use client";
import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveTrade, deleteTrade } from "@/app/actions";
import type { Fact } from "@/lib/data";
import { type Kind, type Lookup, type Reply } from "@/lib/schemas";
import { deviceDate } from "@/lib/format";
import { outcome } from "@/core/calc";
import { Feedback } from "./Forms";
type Props = {
  trade?: Fact;
  lists: Record<Kind, Lookup[]>;
  symbols: string[];
  threshold: number;
  owner: string;
};
export function TradeForm({ trade, lists, symbols, threshold, owner }: Props) {
  const router = useRouter();
  const [date, setDate] = useState(trade?.trade_date ?? "");
  const [symbol, setSymbol] = useState(trade?.symbol ?? "");
  const [session, setSession] = useState(trade?.session_id ?? "");
  const [result, setResult] = useState(trade?.result_pct.toString() ?? "");
  const [state, run, pending] = useActionState(
    async (prev: Reply, data: FormData) => {
      const reply = await saveTrade(trade?.id ?? null, prev, data);
      if (reply.message) {
        if (!trade)
          try {
            localStorage.setItem(
              owner + ":last",
              JSON.stringify([symbol.trim().toUpperCase(), session]),
            );
          } catch {}
        if (!trade) {
          router.replace("/trades?saved=1");
          router.refresh();
        }
      }
      return reply;
    },
    {},
  );
  useEffect(() => {
    if (trade) return;
    setDate(deviceDate());
    try {
      const last: unknown = JSON.parse(
        localStorage.getItem(owner + ":last") ?? "null",
      );
      if (Array.isArray(last) && typeof last[0] === "string")
        setSymbol(last[0]);
      if (
        Array.isArray(last) &&
        lists.sessions.some((s) => s.id === last[1] && !s.archived_at)
      )
        setSession(last[1]);
    } catch {}
  }, [trade, owner, lists.sessions]);
  const [armed, arm] = useState(false),
    [deletion, setDeletion] = useState<Reply>({});
  const [deleting, start] = useTransition();
  useEffect(() => {
    if (!deletion.deleted) return;
    const timer = setTimeout(() => {
      router.replace("/trades");
      router.refresh();
    }, 10000);
    return () => clearTimeout(timer);
  }, [deletion.deleted, router]);
  function remove(undo: boolean) {
    if (!trade) return;
    start(async () => {
      const reply = await deleteTrade(trade.id, undo);
      setDeletion(reply.error && undo ? { ...reply, deleted: true } : reply);
      arm(false);
    });
  }
  if (deletion.deleted)
    return (
      <section className="panel">
        <p role="status">Trade deleted.</p>
        {deletion.error && <Feedback state={deletion} />}
        <button disabled={deleting} onClick={() => remove(true)}>
          {deleting ? "Restoring…" : "Undo deletion"}
        </button>
      </section>
    );
  return (
    <section className="panel">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => run(data));
        }}
      >
        <fieldset disabled={pending || deleting}>
          <div className="formgrid">
            <label>
              Date
              <input
                name="trade_date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Symbol
              <input
                list="symbols"
                name="symbol"
                required
                maxLength={20}
                autoCapitalize="characters"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
              />
              <datalist id="symbols">
                {symbols.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </datalist>
            </label>
          </div>
          <fieldset>
            <legend>Direction</legend>
            <div className="toggle">
              {["long", "short"].map((d) => (
                <label key={d}>
                  <input
                    type="radio"
                    name="direction"
                    value={d}
                    defaultChecked={d === (trade?.direction ?? "long")}
                  />
                  {d}
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            Result (%)
            <input
              name="result_pct"
              type="number"
              step=".001"
              min="-100"
              max="1000"
              inputMode="decimal"
              required
              value={result}
              onChange={(e) => setResult(e.target.value)}
            />
          </label>
          {result !== "" && (
            <output className={"outcome " + outcome(Number(result), threshold)}>
              {{ win: "Win", loss: "Loss", breakeven: "Breakeven" }[
                outcome(Number(result), threshold)
              ]}
            </output>
          )}
          <div className="formgrid">
            {(["sessions", "setups", "emotions"] as const).map((k) => {
              const name = (
                {
                  sessions: "session_id",
                  setups: "setup_id",
                  emotions: "emotion_id",
                } as const
              )[k];
              return (
                <label className="capitalize" key={k}>
                  {k.slice(0, -1)}
                  <select
                    name={name}
                    {...(k === "sessions"
                      ? {
                          value: session,
                          onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
                            setSession(e.target.value),
                        }
                      : { defaultValue: trade?.[name] ?? "" })}
                  >
                    <option value="">Unspecified</option>
                    {lists[k]
                      .filter((x) => !x.archived_at || x.id === trade?.[name])
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </select>
                </label>
              );
            })}
            <label>
              Followed the plan?
              <select
                name="plan_followed"
                defaultValue={
                  trade?.plan_followed == null
                    ? ""
                    : trade.plan_followed
                      ? "yes"
                      : "no"
                }
              >
                <option value="">Not rated</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
          </div>
          <label>
            Note
            <textarea
              name="note"
              maxLength={4000}
              defaultValue={trade?.note ?? ""}
              rows={3}
            />
          </label>
          <div className="actions">
            <button>{pending ? "Saving…" : "Save trade"}</button>
            <Link href="/trades">Back to trades</Link>
          </div>
        </fieldset>
        <Feedback state={state} />
      </form>
      {trade && (
        <div className="actions">
          <button
            disabled={deleting || pending}
            className="quiet"
            onClick={() => (armed ? remove(false) : arm(true))}
          >
            {deleting
              ? "Deleting…"
              : armed
                ? "Confirm deletion"
                : "Delete trade"}
          </button>
          {armed && (
            <button className="quiet" onClick={() => arm(false)}>
              Cancel
            </button>
          )}
          <Feedback state={deletion} />
        </div>
      )}
    </section>
  );
}
