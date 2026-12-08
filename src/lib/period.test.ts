import { describe, expect, it } from "vitest";
import { parsePeriod, parseReviewPeriod } from "./period";
import { parseFilters, tradesHref } from "./schemas";

describe("period", () => {
  const months = ["2026-07", "2026-08"];
  it("defaults to the latest month with trades", () =>
    expect(parsePeriod(undefined, months)).toMatchObject({
      kind: "month",
      key: "2026-08",
      label: "Aug 2026",
      from: "2026-08-01",
      to: "2026-08-31",
      prev: "2026-07",
      next: "2026-09",
    }));
  it("defaults to All-time with no trades and ignores bad values", () => {
    expect(parsePeriod(undefined, []).kind).toBe("all");
    expect(parsePeriod("2026-13", months).key).toBe("2026-08");
    expect(parsePeriod("x", []).key).toBe("all");
  });
  it("reads a year, all-time and month edges", () => {
    expect(parsePeriod("2026", months)).toMatchObject({ from: "2026-01-01", to: "2026-12-31", prev: "2025" });
    expect(parsePeriod("all", months)).toEqual({ kind: "all", key: "all", label: "All-time" });
    expect(parsePeriod("2026-01", months)).toMatchObject({ prev: "2025-12", next: "2026-02" });
    expect(parsePeriod("2028-02", months).to).toBe("2028-02-29");
  });
});

describe("filters", () => {
  it("reads valid values and drops invalid ones", () => {
    expect(
      parseFilters({
        symbol: " eur ",
        from: "2026-08-01",
        to: "nope",
        session: "London/NY Overlap",
        direction: "up",
        result: "win",
        plan: "(none)",
        weekday: ["Mon", "Tue"],
        page: "3",
        extra: "x",
      }),
    ).toEqual({
      symbol: "EUR",
      from: "2026-08-01",
      session: "London/NY Overlap",
      result: "win",
      plan: "(none)",
      weekday: "Mon",
      page: 3,
    });
    expect(parseFilters({ page: "-2", symbol: "" })).toEqual({ symbol: "", page: 1 });
  });
  it("builds links and round-trips", () => {
    const href = tradesHref({ session: "London/NY Overlap", from: "2026-08-01", page: 1 });
    expect(href).toBe("/trades?session=London%2FNY+Overlap&from=2026-08-01");
    const back = parseFilters(Object.fromEntries(new URL(href, "http://x").searchParams));
    expect(back).toMatchObject({ session: "London/NY Overlap", from: "2026-08-01" });
    expect(tradesHref({})).toBe("/trades");
  });
});

describe("review periods", () => {
  it("defaults to the week holding today, Monday first", () => {
    expect(parseReviewPeriod(null, null, "2026-08-13")).toMatchObject({
      period: "week",
      start: "2026-08-10",
      to: "2026-08-16",
      label: "10 Aug – 16 Aug 2026",
      prev: "w=2026-08-03",
      next: "w=2026-08-17",
    });
  });
  it("crosses month and year ends", () => {
    expect(parseReviewPeriod("2026-01-01", null, "2026-08-13")).toMatchObject({ start: "2025-12-29", to: "2026-01-04" });
    expect(parseReviewPeriod(null, "2026-12", "2026-08-13")).toMatchObject({
      period: "month",
      from: "2026-12-01",
      to: "2026-12-31",
      next: "m=2027-01",
    });
  });
  it("ignores invalid values", () => {
    expect(parseReviewPeriod("nope", "2026-13", "2026-08-13").start).toBe("2026-08-10");
  });
});
