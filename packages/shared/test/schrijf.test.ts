import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { leesCsv, leesJson, leesXlsx, schrijfCsv, schrijfJson, schrijfXlsx, type Bron } from "../src/io/index.js";

const bron: Bron = {
  bestand: "x.xlsx",
  soort: "xlsx",
  tabellen: [
    {
      naam: "Klanten",
      rijen: 2,
      kolommen: [
        { naam: "ID", waarden: ["K1", "K2"] },
        { naam: "Geheim", waarden: ["a", null], verborgen: true },
        { naam: "Bedrag", waarden: [1234.5, 12], numFmt: '"€" #,##0.00' },
        { naam: "BTW", waarden: [259.25, 2.52], formule: "ROUND(C{r}*0.21,2)" },
        { naam: "Datum", waarden: [new Date(Date.UTC(2026, 0, 31)), new Date(Date.UTC(2025, 11, 1))] },
        { naam: "Actief", waarden: [true, false] },
      ],
    },
    { naam: "Leeg", rijen: 0, kolommen: [{ naam: "x", waarden: [] }], verborgen: true },
  ],
};

describe("schrijfXlsx", () => {
  it("schrijft tabbladen, kolomvolgorde, formules met resultaat, opmaak en verborgen kolommen", async () => {
    const data = await schrijfXlsx(bron);
    const terug = await leesXlsx(data);
    expect(terug.tabellen.map((t) => t.naam)).toEqual(["Klanten", "Leeg"]);
    const k = terug.tabellen[0]!;
    expect(k.kolommen.map((c) => c.naam)).toEqual(["ID", "Geheim", "Bedrag", "BTW", "Datum", "Actief"]);
    expect(k.kolommen[1]!.verborgen).toBe(true);
    expect(k.kolommen[3]!.formule).toBe("ROUND(C{r}*0.21,2)");
    expect(k.kolommen[3]!.waarden).toEqual([259.25, 2.52]);
    expect(k.kolommen[2]!.numFmt).toBe('"€" #,##0.00');
    expect((k.kolommen[4]!.waarden[0] as Date).toISOString().slice(0, 10)).toBe("2026-01-31");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(data as unknown as ArrayBuffer);
    expect(wb.getWorksheet("Leeg")!.state).toBe("hidden");
  });
});

describe("schrijfCsv en schrijfJson", () => {
  it("CSV met puntkomma en Nederlandse notatie leest exact terug", () => {
    const csv = schrijfCsv(bron.tabellen[0]!);
    expect(csv.split("\n")[0]).toBe("ID;Geheim;Bedrag;BTW;Datum;Actief");
    expect(csv).toContain("1234,5");
    const t = leesCsv(csv, "Klanten.csv").tabellen[0]!;
    expect(t.kolommen[2]!.waarden).toEqual([1234.5, 12]);
    expect((t.kolommen[4]!.waarden[1] as Date).toISOString().slice(0, 10)).toBe("2025-12-01");
  });

  it("zet scheidingstekens en aanhalingstekens tussen quotes", () => {
    const csv = schrijfCsv({ naam: "t", rijen: 1, kolommen: [{ naam: "a", waarden: ['x;"y"'] }] });
    expect(leesCsv(csv, "t.csv").tabellen[0]!.kolommen[0]!.waarden).toEqual(['x;"y"']);
  });

  it("JSON: één tabel als lijst, meerdere als object", () => {
    const een = JSON.parse(schrijfJson({ ...bron, tabellen: [bron.tabellen[0]!] }));
    expect(Array.isArray(een)).toBe(true);
    expect(een[0]).toMatchObject({ ID: "K1", Bedrag: 1234.5, Datum: "2026-01-31", Actief: true });
    const meer = leesJson(schrijfJson(bron), "x.json");
    expect(meer.tabellen.map((t) => t.naam)).toEqual(["Klanten", "Leeg"]);
  });
});
