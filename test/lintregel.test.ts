// Bewijst dat de lintregel netwerkcode in shared/core echt tegenhoudt, en daarbuiten niet.
import { beforeAll, describe, expect, it } from "vitest";
import { ESLint } from "eslint";

const eslint = new ESLint();

// Eerste ESLint-run laadt typescript-eslint en is traag; ruim opwarmen.
beforeAll(() => eslint.lintText("", { filePath: "packages/shared/src/x.ts" }), 60_000);

async function fouten(code: string, bestand: string): Promise<string[]> {
  const [res] = await eslint.lintText(code, { filePath: bestand });
  return (res?.messages ?? []).map((m) => m.ruleId ?? "").filter(Boolean);
}

describe("lintregel: geen netwerk in shared en core", () => {
  it.each([
    ["packages/shared/src/x.ts", 'import http from "node:http";\nexport const a = http;\n', "no-restricted-imports"],
    ["packages/core/src/x.ts", 'export const a = () => fetch("x");\n', "no-restricted-globals"],
    ["packages/core/src/y.ts", "export const a = new XMLHttpRequest();\n", "no-restricted-globals"],
    ["packages/shared/src/x.ts", 'export const a = navigator.sendBeacon("x");\n', "no-restricted-properties"],
  ])("%s weigert netwerkcode", async (bestand, code, regel) => {
    expect(await fouten(code, bestand)).toContain(regel);
  });

  it("de webapp valt buiten deze regel (daar blokkeert de CSP het netwerk)", async () => {
    expect(await fouten('export const a = () => fetch("x");\n', "packages/web/src/x.ts")).toEqual([]);
  });
});
