"use client";
import { useOnline, useOutbox, useSyncStatus } from "@/lib/offline/hooks";
import { retryFailed } from "@/lib/offline/sync";

function time(iso: string) {
  const d = new Date(iso);
  return (
    String(d.getHours()).padStart(2, "0") +
    ":" +
    String(d.getMinutes()).padStart(2, "0")
  );
}

/** Synced (time) · Syncing · Offline · N pending · Failed · Retry. */
export function SyncPill() {
  const status = useSyncStatus();
  const outbox = useOutbox();
  const online = useOnline();
  if (status.phase === "auth")
    return (
      <a className="pill failed" href="/login" role="status">
        Sign in to sync
      </a>
    );
  if (outbox.failed > 0 || status.phase === "error")
    return (
      <span
        className="pill failed"
        role="status"
        title={outbox.reason ?? status.message ?? undefined}
      >
        Failed ·{" "}
        <button type="button" onClick={() => void retryFailed()}>
          Retry
        </button>
      </span>
    );
  if (!online || status.phase === "offline")
    return (
      <span className="pill offline" role="status">
        Offline{outbox.pending ? ` · ${outbox.pending} pending` : ""}
      </span>
    );
  if (status.phase === "syncing")
    return (
      <span className="pill syncing" role="status">
        Syncing
      </span>
    );
  return (
    <span className="pill" role="status">
      {status.lastSynced
        ? "Synced " + time(status.lastSynced)
        : "Not synced yet"}
    </span>
  );
}

/** The reason sync failed, visible on every screen (the pill only has room for "Failed"). */
export function SyncProblem() {
  const status = useSyncStatus();
  const outbox = useOutbox();
  if (outbox.failed === 0 && status.phase !== "error") return null;
  const reason =
    outbox.reason ??
    status.message ??
    "Some changes could not be saved to the cloud.";
  return (
    <div className="warnBox syncProblem" role="alert">
      <p>
        <b>Not synced.</b> {reason} Your trades are safe on this device.
      </p>
      <button
        type="button"
        className="outline"
        onClick={() => void retryFailed()}
      >
        Retry
      </button>
    </div>
  );
}
