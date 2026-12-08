export const metadata = { title: "Offline" };
export default function Offline() {
  return (
    <main className="login">
      <span className="logo" aria-hidden="true">
        TM
      </span>
      <div className="empty">
        <h1 style={{ marginBottom: 8 }}>You’re offline</h1>
        <p>This page has not been opened on this device yet. Reconnect once and it will work offline after that.</p>
        <div className="actions">
          <a className="button" href="/">
            Open dashboard
          </a>
        </div>
      </div>
    </main>
  );
}
