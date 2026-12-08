// Phase 5 accessibility check: every text colour on the backgrounds it is used
// on meets WCAG AA (4.5:1 for text), in the light and the dark theme.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");
function tokens(selector: string) {
  const start = css.indexOf(selector + " {");
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}
const light = tokens(":root");
const dark = { ...light, ...tokens(':root[data-theme="dark"]') };

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Text colour, then the surfaces it appears on.
const PAIRS: [string, string[]][] = [
  ["text", ["bg", "card", "panel"]],
  ["muted", ["bg", "card", "panel"]],
  ["gain", ["card", "panel", "gain-tint"]],
  ["loss", ["card", "panel", "loss-tint"]],
  ["warn", ["card", "warn-tint"]],
  ["long", ["card", "long-tint"]],
  ["short", ["card", "short-tint"]],
  ["on-selected", ["selected"]],
  ["on-highlight", ["highlight"]],
];

describe("colour contrast (WCAG AA)", () => {
  it("reads the tokens of both themes", () => {
    expect(Object.keys(light).length).toBeGreaterThan(15);
    expect(dark.bg).not.toBe(light.bg);
  });
  for (const [name, theme] of [["light", light], ["dark", dark]] as const)
    for (const [fg, backgrounds] of PAIRS)
      for (const bg of backgrounds)
        it(`${name}: ${fg} on ${bg}`, () => {
          expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(4.5);
        });
});
