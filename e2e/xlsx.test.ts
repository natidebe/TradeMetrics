import { describe, expect, it } from "vitest";
import readXlsx from "read-excel-file/node";
import { parseRows } from "../src/lib/excel";
import { sampleWorkbook } from "./xlsx";

describe("generated sample workbook", () => {
  it("is read by read-excel-file and parses to 11 trades with net +1.5%", async () => {
    const rows = await readXlsx(Buffer.from(sampleWorkbook("QT")), { sheet: "Trade Log" });
    const { valid, errors } = parseRows(rows as unknown[][]);
    expect(errors).toEqual([]);
    expect(valid).toHaveLength(11);
    expect(valid.reduce((s, r) => s + Math.round(r.result_pct * 1000), 0)).toBe(1500);
    expect(valid[1]).toMatchObject({ symbol: "QTB", direction: "short", session: "London" });
  });
});
