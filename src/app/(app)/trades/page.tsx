import Link from "next/link";
import { listTrades, lookups, PAGE_SIZE } from "@/lib/data";
import { NONE, parseFilters, tradesHref, type Filters } from "@/lib/schemas";
import { TradeList } from "@/components/TradeList";

type Search = Record<string, string | string[] | undefined>;

const LABELS: Record<Exclude<keyof Filters, "page">, string> = {
  symbol: "Symbol",
  from: "From",
  to: "To",
  session: "Session",
  setup: "Setup",
  emotion: "Emotion",
  direction: "Direction",
  result: "Result",
  plan: "Plan",
  weekday: "Weekday",
};

function Choice({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string | undefined;
  options: [string, string][];
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value ?? ""}>
        <option value="">Any</option>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function Trades({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const filters = parseFilters(search);
  const [{ rows, total }, lists] = await Promise.all([listTrades(filters), lookups()]);
  const { page, ...rest } = filters;
  const active = (Object.keys(LABELS) as (keyof typeof LABELS)[]).filter(
    (k) => rest[k] !== undefined && rest[k] !== "",
  );
  const names = (kind: keyof typeof lists): [string, string][] => [
    ...lists[kind].map((x): [string, string] => [x.name, x.name + (x.archived_at ? " (archived)" : "")]),
    [NONE, "Not set"],
  ];
  const shown = (k: keyof typeof LABELS) => {
    const v = String(rest[k]);
    if (v === NONE) return "not set";
    return k === "plan" ? (v === "yes" ? "followed" : "not followed") : v;
  };
  return (
    <>
      <header>
        <h1>Trades</h1>
        {search.saved === "1" && <p role="status">Trade saved.</p>}
      </header>
      <section className="panel">
        <details className="filters" open={active.length > 0 || undefined}>
          <summary>Filters{active.length ? ` (${active.length})` : ""}</summary>
          <form>
            <div className="formgrid">
              <label>
                Symbol
                <input name="symbol" defaultValue={rest.symbol} maxLength={20} autoCapitalize="characters" />
              </label>
              <label>
                From
                <input type="date" name="from" defaultValue={rest.from} />
              </label>
              <label>
                To
                <input type="date" name="to" defaultValue={rest.to} />
              </label>
              <Choice name="session" label="Session" value={rest.session} options={names("sessions")} />
              <Choice name="setup" label="Setup" value={rest.setup} options={names("setups")} />
              <Choice name="emotion" label="Emotion" value={rest.emotion} options={names("emotions")} />
              <Choice
                name="direction"
                label="Direction"
                value={rest.direction}
                options={[["long", "Long"], ["short", "Short"]]}
              />
              <Choice
                name="result"
                label="Result"
                value={rest.result}
                options={[["win", "Win"], ["loss", "Loss"], ["breakeven", "Breakeven"]]}
              />
              <Choice
                name="plan"
                label="Followed the plan?"
                value={rest.plan}
                options={[["yes", "Yes"], ["no", "No"], [NONE, "Not rated"]]}
              />
              <Choice
                name="weekday"
                label="Weekday"
                value={rest.weekday}
                options={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => [d, d])}
              />
            </div>
            <div className="actions">
              <button>Apply filters</button>
              {active.length > 0 && <Link href="/trades">Clear all</Link>}
            </div>
          </form>
        </details>
        {active.length > 0 && (
          <ul className="chips" aria-label="Active filters">
            {active.map((k) => (
              <li key={k}>
                <Link
                  href={tradesHref({ ...rest, [k]: undefined })}
                  aria-label={`Remove filter ${LABELS[k]}: ${shown(k)}`}
                >
                  {LABELS[k]}: {shown(k)} ✕
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="muted">
          {total} {total === 1 ? "trade" : "trades"}
        </p>
        {rows.length ? (
          <TradeList rows={rows} />
        ) : (
          <p>
            {active.length ? (
              <>
                No trades match these filters. <Link href="/trades">Clear the filters</Link> or
                change them above.
              </>
            ) : page > 1 ? (
              <>
                No trades on this page. <Link href="/trades">Go to the first page</Link>.
              </>
            ) : (
              <>
                No trades yet. <Link href="/trades/new">Add a trade</Link> or{" "}
                <Link href="/import">import your workbook</Link>.
              </>
            )}
          </p>
        )}
        <div className="actions">
          {page > 1 && <Link href={tradesHref({ ...rest, page: page - 1 })}>Previous</Link>}
          {total > PAGE_SIZE && (
            <span>
              Page {page} of {Math.ceil(total / PAGE_SIZE)}
            </span>
          )}
          {page * PAGE_SIZE < total && <Link href={tradesHref({ ...rest, page: page + 1 })}>Next</Link>}
        </div>
      </section>
    </>
  );
}
