import { describe, expect, it } from "vitest";
import { schemaMissing } from "./data";

describe("schemaMissing", () => {
  it("recognises a missing column or table, from Postgres or PostgREST", () => {
    for (const code of ["42703", "42P01", "PGRST204", "PGRST205"]) expect(schemaMissing({ code })).toBe(true);
  });
  it("leaves other errors alone", () => {
    for (const e of [{ code: "23505" }, { code: "42501" }, new Error("x"), null, "42703"]) expect(schemaMissing(e)).toBe(false);
  });
});
