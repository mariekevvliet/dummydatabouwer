// Scant de cellen en opmerkingen van de Excel-fixture met de regex-herkenners en controleert
// dat elk geplant gegeven van een regex-type gevonden wordt. Namen, plaatsen en organisaties
// vraagt om NER (fase 4) of de kolomregel (fase 3) en tellen hier niet mee.
import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { MANIFEST_PAD, WERKBOEK_PAD, type Manifest } from "../../../fixtures/scripts/maak-werkboek.js";
import { detecteer, type PiiType } from "../src/detect/index.js";

const REGEX_TYPES = new Set<PiiType>(["EMAIL", "TELEFOON", "BSN", "IBAN", "POSTCODE", "KENTEKEN", "KVK", "DATUM", "ADRES"]);

let wb: ExcelJS.Workbook;
let manifest: Manifest;

beforeAll(async () => {
  wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(WERKBOEK_PAD);
  manifest = JSON.parse(await readFile(MANIFEST_PAD, "utf8")) as Manifest;
});

function tekstVan(cel: ExcelJS.Cell, opmerking: boolean): string {
  if (opmerking) {
    const n = cel.note;
    return typeof n === "string" ? n : (n?.texts ?? []).map((t) => t.text).join("");
  }
  const v = cel.value;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return v === null || v === undefined ? "" : String(v);
}

describe("fixture-scan met regex-herkenners", () => {
  it("vindt elk geplant gegeven van een regex-type, ook in vrije tekst en opmerkingen", () => {
    const gemist: string[] = [];
    let getoetst = 0;
    for (const g of manifest.geplant) {
      const w = g.waar;
      if (!REGEX_TYPES.has(g.type as PiiType)) continue;
      if (w.soort !== "cel" && w.soort !== "vrije-tekst" && w.soort !== "opmerking") continue;
      const cel = wb.getWorksheet(w.blad)!.getCell(w.cel);
      const tekst = tekstVan(cel, w.soort === "opmerking");
      // Binnen een KvK-kolom is de kolom zelf de context (dat regelt fase 3 via de kolomregel).
      const ds = detecteer(tekst, { kvkZonderContext: g.type === "KVK" });
      getoetst++;
      const raak = ds.some((d) => d.type === g.type && (d.tekst === g.waarde || d.genormaliseerd === g.waarde));
      if (!raak) gemist.push(`${g.type} ${w.blad}!${w.cel} (${w.soort})`);
    }
    expect(getoetst).toBeGreaterThan(200);
    expect(gemist, gemist.join("\n")).toEqual([]);
  });

  it("vindt geen regex-treffers in de bedragen, order-ID's en segmenten", () => {
    const orders = wb.getWorksheet("Orders")!;
    const vals: string[] = [];
    for (const kol of ["A", "D", "G"]) orders.getColumn(kol).eachCell((c, r) => r > 1 && vals.push(String(c.value)));
    wb.getWorksheet("Klanten")!.getColumn("O").eachCell((c, r) => r > 1 && vals.push(String(c.value)));
    const fout = vals.flatMap((v) => detecteer(v).map((d) => `${d.type}:${d.tekst}`));
    expect(fout).toEqual([]);
  });
});
