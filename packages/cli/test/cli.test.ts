import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { leesXlsx } from "@dummydatabouwer/shared";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { WERKBOEK_PAD } from "../../../fixtures/scripts/maak-werkboek.js";

const run = promisify(execFile);
const hier = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(hier, "../../..");
const TSX = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
const CLI = path.resolve(hier, "../src/index.ts");

describe("dummy CLI", { timeout: 60_000 }, () => {
  it("profile schrijft profiel en schema, met hernoemde tabel", async () => {
    const map = await mkdtemp(path.join(tmpdir(), "dummy-"));
    const uit = path.join(map, "p.json");
    const schema = path.join(map, "s.md");
    const r = await run(process.execPath, [TSX, CLI, "profile", WERKBOEK_PAD, "-o", uit, "--schema", schema, "--hernoem", "Dossier Scholten=Dossier"], { cwd: root });
    expect(r.stderr).toMatch(/Klanten: 25 rijen/);
    expect(r.stderr).toMatch(/koppeling: Orders\.KlantID → Klanten\.KlantID/);
    const p = JSON.parse(await readFile(uit, "utf8"));
    expect(p.tabellen.map((t: { naam: string }) => t.naam)).toEqual(["Klanten", "Orders", "Dossier"]);
    expect(await readFile(schema, "utf8")).toMatch(/## Orders \(60 rijen\)/);
  });

  it("synth maakt Excel, CSV, JSON, rapport en README; sleutels kloppen", async () => {
    const map = await mkdtemp(path.join(tmpdir(), "dummy-synth-"));
    const r = await run(process.execPath, [TSX, CLI, "synth", WERKBOEK_PAD, "-o", map, "--seed", "5", "--rijen", "100", "--formaat", "xlsx,csv,json"], { cwd: root });
    expect(r.stderr).toMatch(/Klanten: 100 synthetische rijen/);
    expect(r.stderr).toMatch(/Orders: 240 synthetische rijen/);
    expect(r.stderr).toMatch(/controle: (ok|let op)/);
    const bestanden = await readdir(map);
    for (const b of ["klantenbestand.synthetisch.xlsx", "Klanten.synthetisch.csv", "klantenbestand.synthetisch.json", "profile.json", "schema.md", "rapport.html", "rapport.json", "README.md"]) {
      expect(bestanden, b).toContain(b);
    }
    const terug = await leesXlsx(new Uint8Array(await readFile(path.join(map, "klantenbestand.synthetisch.xlsx"))));
    const ids = new Set(terug.tabellen[0]!.kolommen.find((k) => k.naam === "KlantID")!.waarden);
    for (const v of terug.tabellen[1]!.kolommen.find((k) => k.naam === "KlantID")!.waarden) expect(ids.has(v)).toBe(true);
    expect(terug.tabellen[1]!.kolommen.find((k) => k.naam === "BTW")!.formule).toBe("ROUND(D{r}*0.21,2)");
    expect(terug.tabellen[0]!.kolommen.find((k) => k.naam === "BSN")!.verborgen).toBe(true);
  });
});
