"use client";
import Link from "next/link";
import { useEffect } from "react";

/** A screen failed: keep the navigation, explain, offer a retry. */
export default function ScreenError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="empty" role="alert" style={{ marginTop: 24 }}>
      <h1 style={{ marginBottom: 8, fontSize: 24 }}>This screen could not be shown</h1>
      <p>Your trades are safe: they are stored on this device and in the cloud. Try again, or go back to the dashboard.</p>
      {error.digest && <p className="muted mono">Reference {error.digest}</p>}
      <div className="actions">
        <button onClick={reset}>Try again</button>
        <Link className="button outline" href="/">
          Dashboard
        </Link>
      </div>
    </div>
  );
}
