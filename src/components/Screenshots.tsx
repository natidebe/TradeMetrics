"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { db, type LocalTrade, type Slot } from "@/lib/offline/db";
import { useLive, useOnline } from "@/lib/offline/hooks";
import { Icon } from "./Icons";

export type ShotRef = { tradeId: string; slot: Slot; path: string | null };
const SLOTS: Slot[] = ["before", "after"];
const TITLE: Record<Slot, string> = { before: "Before", after: "After" };

/** Screenshots each trade has, in the cloud or still only on this device. */
export function useShots(rows: readonly LocalTrade[]): Map<string, ShotRef[]> {
  const local = useLive(
    async () =>
      new Set((await db().blobs.toCollection().primaryKeys()) as string[]),
    [],
  );
  return useMemo(() => {
    const map = new Map<string, ShotRef[]>();
    for (const r of rows) {
      const refs = SLOTS.filter(
        (s) => r[`${s}_path`] || local?.has(`${r.id}:${s}`),
      ).map((slot) => ({
        tradeId: r.id,
        slot,
        path: r[`${slot}_path`],
      }));
      if (refs.length) map.set(r.id, refs);
    }
    return map;
  }, [rows, local]);
}

/**
 * Image address for a screenshot: the copy on this device first (works offline
 * and before upload), else the cloud copy through a one-hour signed URL.
 */
export function useShotSrc(
  tradeId: string | undefined,
  slot: Slot,
  path: string | null,
  pending?: Blob,
) {
  const online = useOnline();
  const stored = useLive(
    async () =>
      tradeId
        ? ((await db().blobs.get(`${tradeId}:${slot}`))?.blob ?? null)
        : null,
    [tradeId, slot],
  );
  const blob = pending ?? stored ?? null;
  const [local, setLocal] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!blob) return setLocal(null);
    const url = URL.createObjectURL(blob);
    setLocal(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  useEffect(() => setBroken(false), [path]);
  const remote =
    path && online && !broken
      ? "/api/screenshots?path=" + encodeURIComponent(path)
      : null;
  return {
    src: local ?? remote,
    local: local !== null,
    onError: () => setBroken(true),
  };
}

function ShotImage({
  shot,
  className,
  label,
}: {
  shot: ShotRef;
  className?: string;
  label: string;
}) {
  const { src, onError } = useShotSrc(shot.tradeId, shot.slot, shot.path);
  if (!src)
    return (
      <span className={"shotMissing " + (className ?? "")}>
        <Icon name="image" />
        <small>{shot.path ? "Shows when online" : "Not available"}</small>
      </span>
    );
  return (
    <img
      className={className}
      src={src}
      alt={label}
      loading="lazy"
      onError={onError}
    />
  );
}

/** Full-size preview dialog. Esc, Close or a tap outside closes it. */
export function PreviewDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="shotViewer"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="cardHead">
        <h2>{title}</h2>
        <button
          type="button"
          className="iconButton"
          onClick={onClose}
          aria-label="Close preview"
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="shotViewerImages">{children}</div>
    </dialog>
  );
}

/** A trade's screenshots, before and after, full size. */
export function ShotViewer({
  shots,
  title,
  onClose,
}: {
  shots: ShotRef[];
  title: string;
  onClose: () => void;
}) {
  return (
    <PreviewDialog title={title} onClose={onClose}>
      {shots.map((s) => (
        <figure key={s.slot}>
          <ShotImage
            shot={s}
            label={`${title}, ${TITLE[s.slot].toLowerCase()} screenshot`}
          />
          <figcaption>{TITLE[s.slot]}</figcaption>
        </figure>
      ))}
    </PreviewDialog>
  );
}

/** Small preview in a trade row; opens the viewer. */
export function ShotThumb({
  shots,
  title,
}: {
  shots: ShotRef[];
  title: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="shotThumb"
        onClick={() => setOpen(true)}
        aria-label={`View ${shots.length === 2 ? "2 screenshots" : "screenshot"} of ${title}`}
      >
        <ShotImage shot={shots[0]} label="" />
        {shots.length > 1 && <span className="count">2</span>}
      </button>
      {open && (
        <ShotViewer
          shots={shots}
          title={title}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
