"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="login">
      <div className="empty">
        <h1 style={{ marginBottom: 8 }}>Something went wrong</h1>
        <p>Your trades are safe on this device. Try again, or reload the app.</p>
        <div className="actions">
          <button onClick={reset}>Try again</button>
          <a className="button outline" href="/">
            Reload
          </a>
        </div>
      </div>
    </main>
  );
}
