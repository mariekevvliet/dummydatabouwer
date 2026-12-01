import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { WERKBOEK_PAD } from "../../../fixtures/scripts/maak-werkboek.js";
import { leesCsv, leesJson, leesTabelBestand, leesXlsx, typeerTekstKolom } from "../src/io/index.js";

describe("leesXlsx", async () => {
  const bron = await leesXlsx(new Uint8Array(await readFile(WERKBOEK_PAD)));

  it("leest alle tabbladen met kopregel en rijen", () => {
    expect(bron.tabellen.map((t) => [t.naam, t.rijen])).toEqual([
      ["Klanten", 25],
      ["Orders", 60],
      [bron.tabellen[2]!.naam, 9], // 8 klanten + de Totaal-rij; de lege rij ertussen telt niet
    ]);
    expect(bron.tabellen[0]!.kolommen.map((k) => k.naam)).toContain("Geboortedatum");
  });

  it("geeft getallen, datums en tekst hun eigen type, en lege cellen als null", () => {
    const klanten = bron.tabellen[0]!;
    const kol = (n: string) => klanten.kolommen.find((k) => k.naam === n)!;
    expect(kol("Geboortedatum").waarden[0]).toBeInstanceOf(Date);
    expect(typeof kol("Naam").waarden[0]).toBe("string");
    expect(kol("Kenteken").waarden).toContain(null);
    expect(kol("BSN").verborgen).toBe(true);
    const orders = bron.tabellen[1]!;
    expect(typeof orders.kolommen.find((k) => k.naam === "Bedrag excl.")!.waarden[0]).toBe("number");
  });

  it("herkent een formule die in de hele kolom hetzelfde is, met {r} voor het rijnummer", () => {
    const orders = bron.tabellen[1]!;
    expect(orders.kolommen.find((k) => k.naam === "BTW")!.formule).toBe("ROUND(D{r}*0.21,2)");
    expect(orders.kolommen.find((k) => k.naam === "Totaal")!.formule).toBe("D{r}+E{r}");
    expect(typeof orders.kolommen.find((k) => k.naam === "BTW")!.waarden[0]).toBe("number");
  });
});

describe("leesCsv", () => {
  it("herkent puntkomma, Nederlandse getallen en datums, en houdt voorloopnullen als tekst", () => {
    const csv = "Naam;Bedrag;Datum;Telefoon;Postcode\nA;1.234,50;05-11-2026;0612345678;1234 AB\nB;12,00;2026-01-31;0201234567;5611 AZ\nC;;31/12/2025;;\n";
    const t = leesCsv(csv, "test.csv").tabellen[0]!;
    const kol = (n: string) => t.kolommen.find((k) => k.naam === n)!.waarden;
    expect(kol("Bedrag")).toEqual([1234.5, 12, null]);
    expect(kol("Datum").map((d) => (d as Date).toISOString().slice(0, 10))).toEqual(["2026-11-05", "2026-01-31", "2025-12-31"]);
    expect(kol("Telefoon")).toEqual(["0612345678", "0201234567", null]);
    expect(t.rijen).toBe(3);
  });

  it("leest ook komma-gescheiden met Engelse decimalen", () => {
    const t = leesCsv("a,b\n1.5,x\n2,y\n", "x.csv").tabellen[0]!;
    expect(t.kolommen[0]!.waarden).toEqual([1.5, 2]);
  });
});

describe("leesJson", () => {
  it("leest een lijst van objecten als één tabel, met geneste velden platgeslagen", () => {
    const t = leesJson(JSON.stringify([{ id: 1, adres: { plaats: "X" }, tags: ["a"] }, { id: 2, adres: { plaats: "Y" } }]), "data.json")
      .tabellen[0]!;
    expect(t.naam).toBe("data");
    expect(t.kolommen.map((k) => k.naam)).toEqual(["id", "adres.plaats", "tags"]);
    expect(t.kolommen[2]!.waarden).toEqual(['["a"]', null]);
  });

  it("leest een object met lijsten als meerdere tabellen", () => {
    const b = leesJson(JSON.stringify({ klanten: [{ id: "K1" }], orders: [{ klant: "K1", datum: "2026-01-02" }] }), "x.json");
    expect(b.tabellen.map((t) => t.naam)).toEqual(["klanten", "orders"]);
    expect(b.tabellen[1]!.kolommen[1]!.waarden[0]).toBeInstanceOf(Date);
  });
});

describe("typeerTekstKolom", () => {
  it("zet lange cijferreeksen (BSN, rekeningnummers) niet om naar getallen", () => {
    expect(typeerTekstKolom(["111222333", "123456782"])).toEqual(["111222333", "123456782"]);
  });
});

describe("leesTabelBestand", () => {
  it("kiest de lezer op extensie en weigert .xls", async () => {
    expect((await leesTabelBestand("a.csv", new TextEncoder().encode("x\n1\n"))).soort).toBe("csv");
    await expect(leesTabelBestand("oud.xls", new Uint8Array())).rejects.toThrow(/xlsx/);
  });
});
