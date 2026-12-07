"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="panel">
      <h1>Journal unavailable</h1>
      <p>Check your connection and try loading the journal again.</p>
      <button onClick={reset}>Try again</button>
    </main>
  );
}
