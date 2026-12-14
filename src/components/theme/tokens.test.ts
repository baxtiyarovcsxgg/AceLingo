import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** WCAG 2.2 contrast checks for the colour tokens in src/app/globals.css. */

const css = readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`${selector} block not found`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5; // 1.4.3 normal text
const UI = 3; // 1.4.11 non-text: control boundaries, focus indicators

// [foreground token, background token, minimum ratio]
const pairs: Array<[string, string, number]> = [
  ["foreground", "background", TEXT],
  ["muted-foreground", "background", TEXT],
  ["surface-foreground", "surface", TEXT],
  ["muted-foreground", "surface", TEXT],
  ["surface-foreground", "surface-raised", TEXT],
  ["muted-foreground", "surface-raised", TEXT],
  ["foreground", "muted", TEXT],
  ["muted-foreground", "muted", TEXT],
  ["primary-foreground", "primary", TEXT],
  ["accent-foreground", "accent", TEXT],
  ["subtle-foreground", "subtle", TEXT],
  ["success-foreground", "success", TEXT],
  ["warning-foreground", "warning", TEXT],
  ["destructive-foreground", "destructive", TEXT],
  ["gradient-foreground", "gradient-from", TEXT],
  ["gradient-foreground", "gradient-to", TEXT],
  // Coloured text and links directly on the page and on cards.
  ["primary", "background", TEXT],
  ["primary", "surface", TEXT],
  ["destructive", "background", TEXT],
  ["destructive", "surface", TEXT],
  ["success", "surface", TEXT],
  ["warning", "surface", TEXT],
  // Control boundaries and focus rings.
  ["input", "background", UI],
  ["input", "surface", UI],
  ["ring", "background", UI],
  ["ring", "surface", UI],
  ["primary", "background", UI],
];

describe.each([".light", ".dark"])("%s tokens", (selector) => {
  const tokens = block(selector);

  it.each(pairs)("%s on %s ≥ %s:1", (fg, bg, min) => {
    const a = tokens[fg];
    const b = tokens[bg];
    expect(a, `--${fg} is missing`).toBeDefined();
    expect(b, `--${bg} is missing`).toBeDefined();
    expect(contrast(a!, b!)).toBeGreaterThanOrEqual(min);
  });

  it("defines the same tokens as the other theme", () => {
    const other = block(selector === ".light" ? ".dark" : ".light");
    expect(Object.keys(tokens).sort()).toEqual(Object.keys(other).sort());
  });
});

describe("contrast()", () => {
  it("matches the WCAG reference values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});
