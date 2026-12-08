"use client";
import { useState, useTransition } from "react";
import { kpis } from "@/core/calc";
import { restoreLabels } from "@/app/actions";
import { backupTrades, buildBackup, imagePath, readBackupZip, writeBackupZip, type Backup } from "@/lib/backup";
import { db } from "@/lib/offline/db";
import { restoreBackup } from "@/lib/offline/restore";
import { syncNow } from "@/lib/offline/sync";
import { useJournal, useOnline } from "@/lib/offline/hooks";
import { deviceDate, signed } from "@/lib/format";
import { message, type Reply } from "@/lib/schemas";
import { Feedback } from "./Forms";
import { Icon } from "./Icons";

/** Settings: builds the ZIP on the device. Screenshots in the cloud are downloaded first. */
export function DownloadBackup() {
  const journal = useJournal();
  const online = useOnline();
  const [state, setState] = useState<Reply>({});
  const [busy, start] = useTransition();
  function run() {
    if (!journal) return;
    setState({});
    start(async () => {
      try {
        const store = db();
        const [reviews, blobs] = await Promise.all([store.reviews.toArray(), store.blobs.toArray()]);
        const images = new Map<string, Uint8Array>();
        const types = new Map<string, string>();
        let missing = 0;
        for (const row of journal.rows.filter((r) => r.deleted_at === null))
          for (const slot of ["before", "after"] as const) {
            const local = blobs.find((b) => b.tradeId === row.id && b.slot === slot)?.blob;
            const path = row[`${slot}_path`];
            let blob: Blob | null = local ?? null;
            if (!blob && path) {
              const res = await fetch("/api/screenshots?path=" + encodeURIComponent(path)).catch(() => null);
              blob = res?.ok ? await res.blob() : null;
              if (!blob) missing++;
            }
            if (!blob) continue;
            const type = blob.type || "image/webp";
            types.set(`${row.id}:${slot}`, type);
            images.set(imagePath(row.id, slot, type), new Uint8Array(await blob.arrayBuffer()));
          }
        const backup = buildBackup({
          rows: journal.rows,
          lookups: journal.lookups,
          reviews,
          threshold: journal.threshold,
          tilt: journal.tilt,
          images: types,
          exportedAt: new Date().toISOString(),
        });
        const file = new Blob([writeBackupZip(backup, images) as BlobPart], { type: "application/zip" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = `trademetrics-${deviceDate()}.zip`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
        setState({
          message:
            `Backup with ${backup.trades.length} trades, ${backup.reviews.length} reviews and ${images.size} screenshots.` +
            (missing ? ` ${missing} screenshots could not be downloaded${online ? "" : " while offline"}.` : ""),
        });
      } catch (e) {
        setState({ error: message(e) });
      }
    });
  }
  return (
    <>
      <button type="button" className="menuRow" onClick={run} disabled={busy || !journal?.loaded}>
        <span className="iconTile">
          <Icon name="zip" />
        </span>
        <span>
          <b>{busy ? "Preparing backup…" : "Download backup (ZIP)"}</b>
          <small>Trades, labels, reviews, settings, CSV and screenshots</small>
        </span>
        <Icon name="right" />
      </button>
      <Feedback state={state} />
    </>
  );
}

/** Import page: restores a ZIP backup into this journal. Safe to run twice. */
export function RestoreBackup() {
  const journal = useJournal();
  const online = useOnline();
  const [loaded, setLoaded] = useState<{ backup: Backup; images: Map<string, Uint8Array> } | null>(null);
  const [state, setState] = useState<Reply>({});
  const [busy, start] = useTransition();
  function load(file?: File) {
    setLoaded(null);
    setState({});
    if (!file) return;
    start(async () => {
      try {
        setLoaded(await readBackupZip(new Uint8Array(await file.arrayBuffer())));
      } catch (e) {
        setState({ error: message(e) });
      }
    });
  }
  function restore() {
    if (!loaded) return;
    start(async () => {
      try {
        const labels = await restoreLabels({ labels: loaded.backup.labels, settings: loaded.backup.settings });
        if (!labels.ids) throw new Error(labels.error ?? "The labels could not be restored.");
        await syncNow();
        const result = await restoreBackup(db(), loaded.backup, loaded.images, labels.ids);
        void syncNow();
        setState({
          message:
            `${result.trades} trades restored, ${result.skipped} already in the journal. ` +
            `${result.reviews} reviews and ${result.images} screenshots added. They upload in the background.`,
        });
        setLoaded(null);
      } catch (e) {
        setState({ error: message(e) });
      }
    });
  }
  const k = loaded ? kpis(backupTrades(loaded.backup), loaded.backup.settings.threshold) : null;
  return (
    <section className="card stack">
      <h2>Restore a ZIP backup</h2>
      <label className="field">
        Backup file
        <input type="file" accept=".zip,application/zip" disabled={busy} onChange={(e) => load(e.target.files?.[0])} />
      </label>
      <p className="muted">
        Restores a backup made with Settings, Download backup. Trades already in the journal are skipped, so it is safe
        to run twice. The backup&apos;s win/loss threshold and warning settings replace the current ones.
      </p>
      {loaded && k && (
        <>
          <dl className="statRows">
            <div>
              <dt className="label">Exported</dt>
              <dd>{loaded.backup.exportedAt.slice(0, 10)}</dd>
            </div>
            <div>
              <dt className="label">Trades</dt>
              <dd>{k.trades}</dd>
            </div>
            <div>
              <dt className="label">Net</dt>
              <dd>{signed(k.net)}</dd>
            </div>
            <div>
              <dt className="label">Reviews · screenshots</dt>
              <dd>
                {loaded.backup.reviews.length} · {loaded.images.size}
              </dd>
            </div>
          </dl>
          <button disabled={busy || !online || !journal?.loaded} onClick={restore}>
            {busy ? "Restoring…" : `Restore ${k.trades} trades`}
          </button>
        </>
      )}
      {!online && <p className="warnBox">Restoring needs a connection.</p>}
      <Feedback state={state} />
    </section>
  );
}
