"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { breakdown } from "@/core/calc";
import { changeLookup, reorderLookups, saveThreshold, saveTilt, signOut } from "@/app/actions";
import { clearLocal, db, type LocalLookup, type LookupKind } from "@/lib/offline/db";
import { syncNow } from "@/lib/offline/sync";
import { useJournal, useOnline, useOutbox } from "@/lib/offline/hooks";
import { message, type Reply } from "@/lib/schemas";
import { signed } from "@/lib/format";
import { applyTheme, readTheme, THEMES, type Theme } from "@/lib/theme";
import { PageHeader, FirstSync } from "../PageHeader";
import { Icon } from "../Icons";
import { SHELL_CACHE } from "../Worker";
import { DownloadBackup } from "../Backup";

const KINDS: [LookupKind, string, string, "setup" | "emotion" | "session" | null][] = [
  ["setups", "Setups", "setup", "setup"],
  ["emotions", "Emotions", "emotion", "emotion"],
  ["sessions", "Sessions", "session", "session"],
  ["checklist", "Checklist", "checklist item", null],
];

/** Runs a server action, then refreshes the local copy so every screen sees the change. */
function useLookupAction() {
  return useActionState(async (prev: Reply, data: FormData) => {
    const reply = await changeLookup(prev, data);
    if (!reply.error) await syncNow();
    return reply;
  }, {});
}

function Feedback({ state }: { state: Reply }) {
  if (!state.error && !state.message) return null;
  return (
    <p className={"feedback" + (state.error ? " danger" : "")} role={state.error ? "alert" : "status"}>
      {state.error ?? state.message}
    </p>
  );
}

function LabelRow({
  item,
  kind,
  count,
  move,
}: {
  item: LocalLookup;
  kind: LookupKind;
  count: number | null;
  move: (step: -1 | 1) => void | undefined;
}) {
  const max = kind === "checklist" ? 120 : 40;
  const [mode, setMode] = useState<"view" | "rename" | "archive">("view");
  const [state, run, pending] = useLookupAction();
  const form = (op: string, extra?: React.ReactNode) => (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="op" value={op} />
      {extra}
    </>
  );
  if (mode === "rename")
    return (
      <li>
        <form
          className="inlineForm"
          style={{ flex: 1, padding: "8px 0" }}
          action={async (data) => {
            run(data);
            setMode("view");
          }}
        >
          {form(
            "rename",
            <label className="field" style={{ flex: 1 }}>
              <span className="srOnly">New name for {item.name}</span>
              <input name="name" defaultValue={item.name} maxLength={max} required autoFocus />
            </label>,
          )}
          <button type="button" className="outline" onClick={() => setMode("view")}>
            Cancel
          </button>
          <button disabled={pending}>Save</button>
        </form>
      </li>
    );
  if (mode === "archive")
    return (
      <li className="confirmRow">
        <span>Archive “{item.name}”?</span>
        <button type="button" className="outline" onClick={() => setMode("view")}>
          Cancel
        </button>
        <form action={run}>
          {form("archive")}
          <button className="destructive solid" disabled={pending}>
            Archive
          </button>
        </form>
      </li>
    );
  return (
    <li>
      <span className="name">
        {item.name}
        {count !== null && (
          <small className="mono">
            {" "}
            · {count} {count === 1 ? "trade" : "trades"}
          </small>
        )}
      </span>
      <Feedback state={state} />
      <button type="button" className="iconButton" title="Move up" aria-label={`Move ${item.name} up`} onClick={() => move(-1)}>
        <Icon name="moveUp" />
      </button>
      <button type="button" className="iconButton" title="Move down" aria-label={`Move ${item.name} down`} onClick={() => move(1)}>
        <Icon name="moveDown" />
      </button>
      <button type="button" className="iconButton" title="Rename" aria-label={`Rename ${item.name}`} onClick={() => setMode("rename")}>
        <Icon name="pencil" />
      </button>
      <button type="button" className="iconButton" title="Archive (keeps it on old trades)" aria-label={`Archive ${item.name}`} onClick={() => setMode("archive")}>
        <Icon name="archive" />
      </button>
    </li>
  );
}

function Labels({ lookups, counts }: { lookups: LocalLookup[]; counts: Record<string, Map<string | null, number>> }) {
  const [tab, setTab] = useState<(typeof KINDS)[number]>(KINDS[0]);
  const [kind, title, single, dim] = tab;
  const [state, run, pending] = useLookupAction();
  const [restoreState, restore] = useLookupAction();
  const [order, setOrder] = useState<Reply>({});
  const items = lookups.filter((l) => l.kind === kind);
  const active = items.filter((l) => !l.archived_at);
  const archived = items.filter((l) => l.archived_at);
  async function move(index: number, step: -1 | 1) {
    const target = index + step;
    if (target < 0 || target >= active.length) return;
    const ids = active.map((l) => l.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    // Show the new order at once; the cloud copy follows.
    await db().transaction("rw", db().lookups, () =>
      Promise.all(ids.map((id, i) => db().lookups.update(id, { sort_order: i + 1 }))),
    );
    const reply = await reorderLookups(kind, [...ids, ...archived.map((l) => l.id)]);
    setOrder(reply);
    await syncNow();
  }
  return (
    <section className="card">
      <h2 style={{ marginBottom: 12 }}>Labels</h2>
      <div className="segmented" role="tablist" aria-label="Label lists">
        {KINDS.map((k) => (
          <button key={k[0]} type="button" role="tab" aria-selected={k === tab} aria-pressed={k === tab} onClick={() => setTab(k)}>
            {k[1]}
          </button>
        ))}
      </div>
      <ul className="labelRows" aria-label={title}>
        {active.map((item, i) => (
          <LabelRow
            key={item.id}
            item={item}
            kind={kind}
            count={dim ? (counts[dim].get(item.name) ?? 0) : null}
            move={(step) => void move(i, step)}
          />
        ))}
      </ul>
      <Feedback state={order.error ? order : {}} />
      {kind === "checklist" && (
        <p className="muted" style={{ marginTop: 8 }}>
          These questions appear at the top of Add trade. Ticks are a prompt only and are not saved.
        </p>
      )}
      {active.length === 0 && <p className="muted" style={{ padding: "12px 0" }}>No {title.toLowerCase()} yet. Add one below.</p>}
      <form className="inlineForm" action={run} style={{ marginTop: 14 }} key={kind}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="op" value="add" />
        <label className="field" style={{ flex: 1 }}>
          New {single}
          <input
            name="name"
            required
            maxLength={kind === "checklist" ? 120 : 40}
            placeholder={kind === "setups" ? "e.g. Liquidity sweep" : kind === "checklist" ? "e.g. Is the higher-timeframe bias clear?" : undefined}
          />
        </label>
        <button disabled={pending}>{pending ? "Adding…" : "Add"}</button>
      </form>
      <Feedback state={state} />
      {archived.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary className="muted" style={{ minHeight: 44, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            Archived ({archived.length}) · still shown on old trades <Icon name="chevron" />
          </summary>
          <ul className="labelRows">
            {archived.map((item) => (
              <li key={item.id}>
                <span className="name muted">{item.name}</span>
                <form action={restore}>
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="op" value="restore" />
                  <button className="iconButton" title="Restore" aria-label={`Restore ${item.name}`}>
                    <Icon name="restore" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <Feedback state={restoreState} />
        </details>
      )}
    </section>
  );
}

function Threshold({ value }: { value: number }) {
  const [state, run, pending] = useActionState(async (prev: Reply, data: FormData) => {
    const reply = await saveThreshold(prev, data);
    if (!reply.error) await syncNow();
    return reply;
  }, {});
  return (
    <section className="card">
      <h2 style={{ marginBottom: 12 }}>Outcome rule</h2>
      <form action={run} className="inlineForm">
        <label className="field">
          Win / Loss threshold
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input
              className="mono"
              name="threshold"
              inputMode="decimal"
              defaultValue={value.toFixed(2)}
              key={value}
              style={{ width: 120, background: "var(--panel)" }}
              required
            />
            <span className="mono muted">%</span>
          </span>
        </label>
        <button className="outline" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
      <p className="muted" style={{ marginTop: 10 }}>
        Above {signed(value)} is a Win, below {signed(-value)} is a Loss. Anything in between, including exactly{" "}
        {signed(value)} and {signed(-value)}, is Breakeven.
      </p>
      <Feedback state={state} />
    </section>
  );
}

function Tilt({ limits }: { limits: { lossStreak: number; dailyTrades: number } }) {
  const [state, run, pending] = useActionState(async (prev: Reply, data: FormData) => {
    const reply = await saveTilt(prev, data);
    if (!reply.error) await syncNow();
    return reply;
  }, {});
  return (
    <section className="card">
      <h2 style={{ marginBottom: 4 }}>Tilt warnings</h2>
      <p className="muted" style={{ marginBottom: 12 }}>
        Shown on Add trade as advice. They never stop you saving. 0 turns a warning off.
      </p>
      <form action={run} className="inlineForm" style={{ flexWrap: "wrap" }} key={limits.lossStreak + ":" + limits.dailyTrades}>
        <label className="field" style={{ display: "grid", gap: 6 }}>
          Losses in a row
          <input className="mono" name="lossStreak" type="number" min={0} max={20} defaultValue={limits.lossStreak} style={{ width: 120 }} required />
        </label>
        <label className="field" style={{ display: "grid", gap: 6 }}>
          Warn from trade number (per day)
          <input className="mono" name="dailyTrades" type="number" min={0} max={50} defaultValue={limits.dailyTrades} style={{ width: 120 }} required />
        </label>
        <button className="outline" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
      <Feedback state={state} />
    </section>
  );
}

function Appearance() {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => setTheme(readTheme()), []);
  useEffect(() => {
    if (theme !== "system") return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => applyTheme("system");
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, [theme]);
  return (
    <section className="card">
      <h2 style={{ marginBottom: 12 }}>Appearance</h2>
      <div className="segmented" role="group" aria-label="Theme">
        {THEMES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={theme === t}
            onClick={() => {
              setTheme(t);
              applyTheme(t);
            }}
          >
            {t === "light" ? "Light" : t === "dark" ? "Dark" : "System"}
          </button>
        ))}
      </div>
      <p className="muted" style={{ marginTop: 8 }}>
        Light is the default. System follows this device&apos;s light or dark setting.
      </p>
    </section>
  );
}

function Account({ email }: { email: string | null }) {
  const outbox = useOutbox();
  const [armed, arm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function leave() {
    setBusy(true);
    try {
      await clearLocal(db());
      if ("caches" in window) await caches.delete(SHELL_CACHE);
      sessionStorage.clear();
      await signOut({});
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  return (
    <section className="card">
      <h2 style={{ marginBottom: 8 }}>Account</h2>
      <p className="muted">Signed in as {email ?? "your account"}</p>
      {outbox.pending > 0 && (
        <p className="warnBox" role="alert">
          {outbox.pending} {outbox.pending === 1 ? "change hasn’t" : "changes haven’t"} synced yet. Signing out now would
          remove {outbox.pending === 1 ? "it" : "them"} from this device.
        </p>
      )}
      {outbox.pending > 0 && armed ? (
        <div className="actions" style={{ marginTop: 12 }}>
          <button type="button" className="outline" onClick={() => arm(false)}>
            Stay signed in
          </button>
          <button type="button" className="destructive solid" disabled={busy} onClick={() => void leave()}>
            Sign out and discard
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="destructive"
          style={{ width: "100%", marginTop: 12 }}
          disabled={busy}
          onClick={() => (outbox.pending > 0 ? arm(true) : void leave())}
        >
          {busy ? "Signing out…" : "Sign out"}
        </button>
      )}
      {error && <p className="feedback danger">{error}</p>}
    </section>
  );
}

export function SettingsView() {
  const journal = useJournal();
  const online = useOnline();
  if (!journal?.loaded)
    return (
      <>
        <PageHeader title="Settings" />
        <FirstSync online={online} />
      </>
    );
  const counts = Object.fromEntries(
    (["setup", "emotion", "session"] as const).map((dim) => [
      dim,
      new Map(breakdown(journal.trades, dim, journal.threshold).map((r) => [r.key, r.trades])),
    ]),
  );
  return (
    <>
      <PageHeader title="Settings" />
      <div className="stack">
        {!online && <p className="warnBox">You are offline. Label, rule and warning changes need a connection.</p>}
        <Labels lookups={journal.lookups} counts={counts} />
        <Threshold value={journal.threshold} />
        <Tilt limits={journal.tilt} />
        <Appearance />
        <section className="card">
          <h2 style={{ marginBottom: 4 }}>Journal data</h2>
          <Link className="menuRow" href="/import">
            <span className="iconTile">
              <Icon name="upload" />
            </span>
            <span>
              <b>Import or restore</b>
              <small>Excel workbook, or a ZIP backup</small>
            </span>
            <Icon name="right" />
          </Link>
          <a className="menuRow" href="/api/export" download>
            <span className="iconTile">
              <Icon name="download" />
            </span>
            <span>
              <b>Export everything</b>
              <small>All trades and labels as JSON</small>
            </span>
            <Icon name="right" />
          </a>
          <DownloadBackup />
        </section>
        <Account email={journal.email} />
      </div>
    </>
  );
}
