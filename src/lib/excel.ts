import { importRow, type ImportRow } from "./schemas";
export function dedupeKey(
  row: Pick<ImportRow, "trade_date" | "symbol" | "direction" | "result_pct">,
) {
  return JSON.stringify([
    row.trade_date,
    row.symbol.trim().toUpperCase(),
    row.direction,
    Math.round(row.result_pct * 1000),
  ]);
}
const directions: Record<string, string> = { buy: "long", sell: "short" };
function direction(value: unknown) {
  const text = String(value ?? "").trim().toLowerCase();
  return directions[text] ?? text;
}
export function parseRows(rows: unknown[][]) {
  const header = rows.findIndex((row) => String(row[0]).trim() === "Date");
  if (header < 0)
    throw new Error(
      "The Trade Log sheet needs a header row starting with Date.",
    );
  const columns = rows[header].map((x) => String(x).trim());
  for (const required of ["Date", "Symbol", "Direction", "R (%)"]) {
    if (!columns.includes(required))
      throw new Error("Missing column: " + required);
  }
  const valid: ImportRow[] = [],
    errors: string[] = [],
    repeats: string[] = [];
  const seen = new Map<string, number>();
  rows.slice(header + 1).forEach((row, index) => {
    if (row.every((v) => v == null || String(v).trim() === "")) return;
    const get = (name: string) => row[columns.indexOf(name)] ?? null;
    const d = get("Date"),
      pct = get("R (%)");
    const parsed = importRow.safeParse({
      trade_date: d instanceof Date ? d.toISOString().slice(0, 10) : d,
      symbol: get("Symbol"),
      direction: direction(get("Direction")),
      result_pct:
        typeof pct === "number" || (typeof pct === "string" && pct.trim())
          ? Math.round(Number(pct) * 100000) / 1000
          : null,
      session: get("Session") || null,
      setup: get("Setup") || null,
      emotion: get("Emotion") || null,
      note: get("Note") || null,
    });
    const line = header + index + 2;
    if (parsed.success) {
      const key = dedupeKey(parsed.data);
      const first = seen.get(key);
      if (first === undefined) seen.set(key, line);
      else
        repeats.push(
          "Row " + line + " matches row " + first +
            " (same date, symbol, direction and result) and will be skipped.",
        );
      valid.push(parsed.data);
    } else
      errors.push(
        "Row " +
          line +
          ": check " +
          parsed.error.issues.map((i) => i.path.join(".")).join(", ") +
          ".",
      );
  });
  return { valid, errors, repeats };
}
export async function parseWorkbook(file: File) {
  const { default: read } = await import("read-excel-file");
  return parseRows(await read(file, { sheet: "Trade Log" }));
}
