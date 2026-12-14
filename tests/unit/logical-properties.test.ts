import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Layouts must mirror for Arabic, so physical left/right Tailwind utilities are banned in
 * favour of logical ones: ms-/me- (margin), ps-/pe- (padding), start-/end- (position),
 * text-start/text-end, rounded-s/-e, border-s/-e, float-start/-end.
 */
const BANNED =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:-?(?:ml|mr|pl|pr|left|right|scroll-ml|scroll-mr|scroll-pl|scroll-pr)-[\w./[\]-]+|text-(?:left|right)|float-(?:left|right)|clear-(?:left|right)|rounded-(?:l|r|tl|tr|bl|br)(?:-[\w[\]]+)?|border-(?:l|r)(?:-[\w[\]]+)?)(?![\w-])/g;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(tsx?|css)$/.test(name) && !name.endsWith(".test.ts") ? [full] : [];
  });
}

const root = path.resolve(__dirname, "../..");

describe("logical properties", () => {
  it("finds physical utilities (self-check)", () => {
    const sample = 'className="ml-2 pr-4 md:left-0 text-right rounded-tl-lg border-r-2 -mr-1"';
    expect(sample.match(BANNED)).toEqual([
      "ml-2",
      "pr-4",
      "md:left-0",
      "text-right",
      "rounded-tl-lg",
      "border-r-2",
      "-mr-1",
    ]);
    expect(
      "ms-2 pe-4 start-0 text-start rounded-s-lg border-e-2 shadow-lg".match(BANNED),
    ).toBeNull();
  });

  it("src/ uses no physical left/right utilities", () => {
    const hits = files(path.join(root, "src")).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) =>
          (line.match(BANNED) ?? []).map((m) => `${path.relative(root, file)}:${i + 1} ${m}`),
        ),
    );
    expect(hits).toEqual([]);
  });
});
