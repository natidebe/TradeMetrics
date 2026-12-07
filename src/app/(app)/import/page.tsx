"use client";
import { useState, useTransition } from "react";
import { parseWorkbook, dedupeKey } from "@/lib/excel";
import { type ImportRow, type Reply, message } from "@/lib/schemas";
import { importTrades } from "@/app/actions";
import { Feedback } from "@/components/Forms";
import { signed } from "@/lib/format";
export default function ImportPage() {
  const [rows, setRows] = useState<ImportRow[]>([]),
    [errors, setErrors] = useState<string[]>([]),
    [repeats, setRepeats] = useState<string[]>([]);
  const [state, setState] = useState<Reply>({}),
    [busy, start] = useTransition();
  function load(file?: File) {
    setRows([]);
    setErrors([]);
    setRepeats([]);
    setState({});
    if (!file) return;
    start(async () => {
      try {
        const preview = await parseWorkbook(file);
        setRows(preview.valid);
        setErrors(preview.errors);
        setRepeats(preview.repeats);
        if (!preview.valid.length)
          setState({
            message:
              "No valid trades found. Check the Trade Log sheet and select the workbook again.",
          });
      } catch (e) {
        setState({ error: message(e) });
      }
    });
  }
  return (
    <>
      <header>
        <h1>Import workbook</h1>
      </header>
      <section className="panel">
        <label>
          Excel workbook
          <input
            type="file"
            accept=".xlsx"
            disabled={busy}
            onChange={(e) => load(e.target.files?.[0])}
          />
        </label>
        <p>
          Select the workbook containing your Trade Log sheet. Review the rows
          below before importing.
        </p>
        {errors.length > 0 && (
          <ul role="status">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {repeats.length > 0 && (
          <>
            <p>
              These rows repeat an earlier row in the file. Trades that match
              on date, symbol, direction and result are treated as one, so only
              the first is imported. If they are separate trades, add the
              repeat by hand after importing.
            </p>
            <ul role="status">
              {repeats.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </>
        )}
        {rows.length > 0 && (
          <>
            <h2>Preview · {rows.length} trades</h2>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Date",
                      "Symbol",
                      "Direction",
                      "Result",
                      "Session",
                      "Setup",
                      "Emotion",
                      "Note",
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={dedupeKey(r) + i}>
                      {[
                        r.trade_date,
                        r.symbol,
                        r.direction,
                        signed(r.result_pct),
                        r.session,
                        r.setup,
                        r.emotion,
                        r.note,
                      ].map((v, k) => (
                        <td key={k}>{v ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              disabled={busy}
              onClick={() =>
                start(async () => {
                  try {
                    setState(await importTrades(rows));
                  } catch (e) {
                    setState({ error: message(e) });
                  }
                })
              }
            >
              Import {rows.length} trades
            </button>
          </>
        )}
        {busy && <p role="status">Processing workbook…</p>}
        <Feedback state={state} />
      </section>
    </>
  );
}
