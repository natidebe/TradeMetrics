import { describe, expect, it } from "vitest";
import { drawdown, plural } from "./format";

describe("plural", () => {
  it("uses the singular only for one", () => {
    expect(plural(1, "trade")).toBe("1 trade");
    expect(plural(0, "trade")).toBe("0 trades");
    expect(plural(2, "loss", "losses")).toBe("2 losses");
  });
});

describe("drawdown", () => {
  it("shows no drawdown without a plus sign, and a fall as negative", () => {
    expect(drawdown(0)).toBe("0.00%");
    expect(drawdown(1.1)).toBe("-1.10%");
  });
});
