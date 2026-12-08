"use client";
// Last resort when the root layout itself fails: no app styles are loaded here.
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#F3F2ED", color: "#111" }}>
        <main style={{ maxWidth: 420, margin: "15vh auto", padding: 24 }}>
          <h1 style={{ fontSize: 24 }}>TradeMetrics could not start</h1>
          <p>Your trades are safe on this device and in the cloud. Reload to try again.</p>
          <button
            onClick={reset}
            style={{ minHeight: 44, padding: "0 20px", borderRadius: 8, border: 0, background: "#111", color: "#fff", font: "inherit" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
