import Link from "next/link";

export default function NotFound() {
  return (
    <main className="login">
      <span className="logo" aria-hidden="true">
        TM
      </span>
      <div className="empty">
        <h1 style={{ marginBottom: 8 }}>Page not found</h1>
        <p>This address is not part of TradeMetrics. Check the link, or open the dashboard.</p>
        <div className="actions">
          <Link className="button" href="/">
            Open dashboard
          </Link>
          <Link className="button outline" href="/trades">
            Trades
          </Link>
        </div>
      </div>
    </main>
  );
}
