import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { enabledLocales } from "./locales";
import { type Messages, messageKeys, withFallback } from "./messages";

const dir = path.resolve(__dirname, "../../../messages");
const load = (locale: string) =>
  JSON.parse(readFileSync(path.join(dir, `${locale}.json`), "utf8")) as Messages;

const en = load("en");
const enKeys = new Set(messageKeys(en));

function leaf(messages: Messages, key: string): string | undefined {
  let node: string | Messages | undefined = messages;
  for (const part of key.split(".")) {
    if (typeof node !== "object") return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

/** ICU argument names, e.g. {count} and {name} in "{count, plural, ...}" or "Hi {name}". */
const args = (message: string) =>
  [...message.matchAll(/\{\s*([A-Za-z0-9_]+)\s*[,}]/g)].map((m) => m[1]).sort();

describe("message catalogs", () => {
  it("has a catalog for every enabled locale and none for others", () => {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(".json", ""));
    expect(files.sort()).toEqual([...enabledLocales].sort());
  });

  describe.each(enabledLocales.filter((l) => l !== "en"))("%s", (locale) => {
    const catalog = load(locale);

    it("has no keys that English lacks", () => {
      expect(messageKeys(catalog).filter((k) => !enKeys.has(k))).toEqual([]);
    });

    it("uses the same arguments as English in every message", () => {
      for (const key of messageKeys(catalog)) {
        expect(args(leaf(catalog, key)!), key).toEqual(args(leaf(en, key)!));
      }
    });

    it("has no empty messages", () => {
      expect(messageKeys(catalog).filter((k) => leaf(catalog, k)!.trim() === "")).toEqual([]);
    });
  });
});

describe("withFallback", () => {
  it("keeps English for keys a locale has not translated", () => {
    const merged = withFallback({ A: { x: "X", y: "Y" }, B: "B" }, { A: { x: "Икс" } });
    expect(merged).toEqual({ A: { x: "Икс", y: "Y" }, B: "B" });
  });
});
