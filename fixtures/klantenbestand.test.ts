// Eerste test: klopt de Excel-fixture? Alles wat de herkenners en de profiler moeten vinden,
// moet hier aantoonbaar in zitten. Anders testen ze niets.
import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { MANIFEST_PAD, WERKBOEK_PAD, maakWerkboek, type Manifest } from "./scripts/maak-werkboek.js";
import { elfproef as isGeldigeBsn, isGeldigeIban } from "@dummydatabouwer/shared";

let wb: ExcelJS.Workbook;
let manifest: Manifest;

beforeAll(async () => {
  wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(WERKBOEK_PAD);
  manifest = JSON.parse(await readFile(MANIFEST_PAD, "utf8")) as Manifest;
});

const tekstVan = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object" && "formula" in v) return String(v.result ?? "");
  return String(v);
};

describe("fixture klantenbestand.xlsx", () => {
  it("is reproduceerbaar: dezelfde seed geeft hetzelfde manifest", async () => {
    const opnieuw = await maakWerkboek();
    expect(opnieuw.manifest).toEqual(manifest);
  });

  it("heeft drie tabbladen, één met een persoonsnaam in de naam", () => {
    expect(wb.worksheets.map((w) => w.name)).toEqual(manifest.bladen);
    expect(manifest.bladen).toHaveLength(3);
    expect(manifest.geplant.some((g) => g.waar.soort === "tabbladnaam")).toBe(true);
  });

  it("heeft een verborgen BSN-kolom met geldige (elfproef) nep-BSN's", () => {
    const klanten = wb.getWorksheet("Klanten")!;
    expect(klanten.getColumn("E").hidden).toBe(true);
    expect(klanten.getCell("E1").value).toBe("BSN");
    const bsns = manifest.geplant.filter((g) => g.type === "BSN");
    expect(bsns.length).toBeGreaterThan(0);
    for (const b of bsns) expect(isGeldigeBsn(b.waarde), b.waarde).toBe(true);
  });

  it("bevat geldige IBANs (mod-97), met en zonder spaties", () => {
    const ibans = manifest.geplant.filter((g) => g.type === "IBAN").map((g) => g.waarde);
    for (const i of ibans) expect(isGeldigeIban(i), i).toBe(true);
    expect(ibans.some((i) => i.includes(" "))).toBe(true);
    expect(ibans.some((i) => !i.includes(" "))).toBe(true);
  });

  it("heeft opmerkingen bij cellen met persoonsgegevens", () => {
    const opm = manifest.geplant.filter((g) => g.waar.soort === "opmerking");
    expect(opm.length).toBeGreaterThan(0);
    for (const g of opm) {
      if (g.waar.soort !== "opmerking") continue;
      const note = wb.getWorksheet(g.waar.blad)!.getCell(g.waar.cel).note;
      const tekst = typeof note === "string" ? note : (note?.texts ?? []).map((t) => t.text).join("");
      expect(tekst).toContain(g.waarde);
    }
  });

  it("elk geplant gegeven staat echt op de genoemde plek", () => {
    for (const g of manifest.geplant) {
      const w = g.waar;
      if (w.soort === "cel" || w.soort === "vrije-tekst") {
        expect(tekstVan(wb.getWorksheet(w.blad)!.getCell(w.cel).value), `${w.blad}!${w.cel}`).toContain(g.waarde);
      } else if (w.soort === "tabbladnaam") {
        expect(w.blad).toContain(g.waarde);
      } else if (w.soort === "eigenschap") {
        expect((wb as unknown as Record<string, string>)[w.eigenschap]).toBe(g.waarde);
      }
    }
  });

  it("heeft formules binnen en tussen tabbladen, en een benoemd bereik", () => {
    expect(manifest.formules.length).toBeGreaterThan(0);
    for (const f of manifest.formules) {
      const v = wb.getWorksheet(f.blad)!.getCell(f.cel).value as ExcelJS.CellFormulaValue;
      expect(v.formula, `${f.blad}!${f.cel}`).toBe(f.formule);
    }
    expect(manifest.formules.some((f) => f.formule.includes("Orders!"))).toBe(true);
    expect(wb.definedNames.getRanges("KlantenLijst").ranges).toHaveLength(1);
  });

  it("behoudt opmaak: kopstijl, valuta, datums", () => {
    const kop = wb.getWorksheet("Klanten")!.getCell("A1");
    expect(kop.font?.bold).toBe(true);
    expect((kop.fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FF24837B");
    expect(wb.getWorksheet("Orders")!.getCell("D2").numFmt).toContain("€");
    expect(wb.getWorksheet("Klanten")!.getCell("J2").value).toBeInstanceOf(Date);
  });

  it("heeft documenteigenschappen met nepnamen", () => {
    const props = manifest.geplant.filter((g) => g.waar.soort === "eigenschap");
    expect(props.map((p) => (p.waar as { eigenschap: string }).eigenschap).sort()).toEqual(
      ["company", "creator", "lastModifiedBy", "manager"],
    );
  });
});
