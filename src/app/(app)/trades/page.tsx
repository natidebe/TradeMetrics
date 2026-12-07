import Link from "next/link";
import { listTrades } from "@/lib/data";
import { TradeList } from "@/components/TradeList";
export default async function Trades({
  searchParams,
}: {
  searchParams: Promise<{ symbol?: string; page?: string; saved?: string }>;
}) {
  const query = await searchParams;
  const symbol =
    typeof query.symbol === "string" ? query.symbol.trim().slice(0, 20) : "";
  const page = Math.max(
    1,
    Math.min(1000000, Number.parseInt(query.page ?? "1", 10) || 1),
  );
  const { rows, total } = await listTrades(symbol, page);
  const url = (p: number) =>
    "/trades?" + new URLSearchParams({ symbol, page: String(p) });
  return (
    <>
      <header>
        <h1>Trades</h1>
        {query.saved === "1" && <p role="status">Trade saved.</p>}
      </header>
      <section className="panel">
        <form className="filter">
          <label>
            Symbol
            <input name="symbol" defaultValue={symbol} maxLength={20} />
          </label>
          <button>Filter</button>
        </form>
        {rows.length ? (
          <TradeList rows={rows} />
        ) : (
          <p>
            {symbol
              ? "No matching trades. Try another symbol."
              : "No trades on this page."}{" "}
            <Link href="/trades/new">Add a trade</Link>
          </p>
        )}
        <div className="actions">
          {page > 1 && <Link href={url(page - 1)}>Previous</Link>}
          <span>Page {page}</span>
          {page * 50 < total && <Link href={url(page + 1)}>Next</Link>}
        </div>
      </section>
    </>
  );
}
