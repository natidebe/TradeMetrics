"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { liveQuery } from "dexie";
import { DEFAULT_THRESHOLD } from "@/core/calc";
import type { Trade } from "@/core/types";
import { DEFAULT_TILT, type TiltLimits } from "@/core/warnings";
import { db, getMeta, type LocalLookup, type LocalReview, type LocalTrade } from "./db";
import { toEngine } from "./repo";
import { syncStatus } from "./sync";

/** Re-runs a Dexie query whenever the tables it reads change. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: () => undefined });
    return () => sub.unsubscribe();
  }, deps);
  return value;
}

export type Journal = {
  /** All local rows, deleted ones included. */
  rows: LocalTrade[];
  /** Active trades for the calculation engine. */
  trades: Trade[];
  lookups: LocalLookup[];
  threshold: number;
  tilt: TiltLimits;
  reviews: LocalReview[];
  email: string | null;
  userId: string | null;
  /** True once the device has ever pulled from the cloud. */
  loaded: boolean;
};

/** The whole local journal. Every screen reads from here, online or offline. */
export function useJournal(): Journal | undefined {
  return useLive(async () => {
    const store = db();
    const [rows, lookups, reviews, threshold, tilt, email, userId] = await Promise.all([
      store.trades.toArray(),
      store.lookups.toArray(),
      store.reviews.toArray(),
      getMeta<number>(store, "threshold"),
      getMeta<TiltLimits>(store, "tilt"),
      getMeta<string | null>(store, "email"),
      getMeta<string>(store, "userId"),
    ]);
    lookups.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    return {
      rows,
      trades: toEngine(rows, lookups),
      lookups,
      threshold: threshold ?? DEFAULT_THRESHOLD,
      tilt: tilt ?? DEFAULT_TILT,
      reviews,
      email: email ?? null,
      userId: userId ?? null,
      loaded: userId !== undefined,
    };
  }, []);
}

export type Outbox = { pending: number; failed: number; reason: string | null };
export function useOutbox(): Outbox {
  return (
    useLive(async () => {
      const ops = await db().outbox.toArray();
      const failed = ops.filter((o) => o.failed);
      return {
        pending: ops.length,
        failed: failed.length,
        reason: failed[0]?.error ?? null,
      };
    }, []) ?? { pending: 0, failed: 0, reason: null }
  );
}

export function useSyncStatus() {
  return useSyncExternalStore(syncStatus.subscribe, syncStatus.get, syncStatus.initial);
}

export function useOnline() {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener("online", notify);
      window.addEventListener("offline", notify);
      return () => {
        window.removeEventListener("online", notify);
        window.removeEventListener("offline", notify);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}
