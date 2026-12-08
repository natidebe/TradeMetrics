"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { SyncPill, SyncProblem } from "./SyncPill";

/** Phone: logo, title, sync pill. Desktop: breadcrumb and a large title. */
export function PageHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <>
      <header className="pageHead">
        <span className="crumb label">TradeMetrics / Journal</span>
        <Link className="logo" href="/" aria-label="TradeMetrics home">
          TM
        </Link>
        <h1>{title}</h1>
        <SyncPill />
        {children}
      </header>
      <SyncProblem />
    </>
  );
}

export function Loading() {
  return (
    <div className="skeleton" role="status" aria-label="Loading your journal">
      <div />
      <div />
      <div />
    </div>
  );
}

/** Shown until the device has pulled the journal once. */
export function FirstSync({ online }: { online: boolean }) {
  return online ? (
    <Loading />
  ) : (
    <div className="empty">
      <h2>Connect once to load your journal</h2>
      <p>
        This device has no saved copy yet. Go online and it will download your
        trades.
      </p>
    </div>
  );
}
