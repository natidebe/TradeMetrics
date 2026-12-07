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
    errors: string[] = [];
  rows.slice(header + 1).forEach((row, index) => {
    if (row.every((v) => v == null || String(v).trim() === "")) return;
    const get = (name: string) => row[columns.indexOf(name)] ?? null;
    const d = get("Date"),
      pct = get("R (%)");
    const parsed = importRow.safeParse({
      trade_date: d instanceof Date ? d.toISOString().slice(0, 10) : d,
      symbol: get("Symbol"),
      direction: String(get("Direction")).trim().toLowerCase(),
      result_pct:
        typeof pct === "number" || (typeof pct === "string" && pct.trim())
          ? Math.round(Number(pct) * 100000) / 1000
          : null,
      session: get("Session") || null,
      setup: get("Setup") || null,
      emotion: get("Emotion") || null,
      note: get("Note") || null,
    });
    if (parsed.success) valid.push(parsed.data);
    else
      errors.push(
        "Row " +
          (header + index + 2) +
          ": check " +
          parsed.error.issues.map((i) => i.path.join(".")).join(", ") +
          ".",
      );
  });
  return { valid, errors };
}
export async function parseWorkbook(file: File) {
  const { default: read } = await import("read-excel-file");
  return parseRows(await read(file, { sheet: "Trade Log" }));
}
