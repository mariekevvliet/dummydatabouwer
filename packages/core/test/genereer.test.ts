import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { fakerNL as faker } from "@faker-js/faker";
import { detecteer, elfproef, isGeldigeIban, leesXlsx, schrijfXlsx, type Bron, type Celwaarde, type Tabel } from "@dummydatabouwer/shared";
import { WERKBOEK_PAD } from "../../../fixtures/scripts/maak-werkboek.js";
import { controleer, genereer, profileer } from "../src/index.js";

const echt = await leesXlsx(new Uint8Array(await readFile(WERKBOEK_PAD)), "klantenbestand.xlsx");
const profiel = profileer(echt);

const tabel = (b: Bron, naam: string) => b.tabellen.find((t) => t.naam === naam)!;
const kolom = (t: Tabel, naam: string) => t.kolommen.find((k) => k.naam === naam)!.waarden;
const gevuld = (ws: Celwaarde[]) => ws.filter((w) => w !== null);

describe("genereer: basis", () => {
  const a = genereer(profiel, { seed: 42 });

  it("maakt dezelfde tabellen, kolommen en aantallen rijen als het origineel", () => {
    expect(a.tabellen.map((t) => t.naam)).toEqual(echt.tabellen.map((t) => t.naam));
    for (const t of a.tabellen) {
      const e = tabel(echt, t.naam);
      expect(t.kolommen.map((k) => k.naam)).toEqual(e.kolommen.map((k) => k.naam));
      expect(t.rijen).toBe(e.rijen);
      for (const k of t.kolommen) expect(k.waarden).toHaveLength(t.rijen);
    }
  });

  it("is reproduceerbaar met dezelfde seed en anders met een andere", () => {
    expect(JSON.stringify(genereer(profiel, { seed: 42 }))).toBe(JSON.stringify(a));
    expect(JSON.stringify(genereer(profiel, { seed: 43 }))).not.toBe(JSON.stringify(a));
  });

  it("kan groter dan het origineel, per factor of per tabel", () => {
    const b = genereer(profiel, { seed: 1, schaal: 4 });
    expect(tabel(b, "Klanten").rijen).toBe(100);
    expect(tabel(b, "Orders").rijen).toBe(240);
    const c = genereer(profiel, { seed: 1, rijen: { Orders: 1000 } });
    expect(tabel(c, "Orders").rijen).toBe(1000);
    expect(tabel(c, "Klanten").rijen).toBe(25);
  });
});

describe("genereer: vorm van persoonsgegevens en identifiers", () => {
  const b = genereer(profiel, { seed: 7, schaal: 8 });
  const k = tabel(b, "Klanten");

  it("identifiers zijn uniek en in dezelfde vorm", () => {
    const ids = kolom(k, "KlantID") as string[];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^KL-\d{5}$/);
    for (const id of kolom(tabel(b, "Orders"), "OrderID") as string[]) expect(id).toMatch(/^ORD-\d{4}$/);
  });

  it("BSN's halen de elfproef, IBANs mod-97, en de herkenners zien het juiste type", () => {
    for (const x of gevuld(kolom(k, "BSN"))) expect(elfproef(String(x))).toBe(true);
    for (const x of gevuld(kolom(k, "IBAN"))) expect(isGeldigeIban(String(x))).toBe(true);
    const typeVan = (s: Celwaarde) => detecteer(String(s))[0]?.type;
    for (const [naam, type] of [["E-mail", "EMAIL"], ["Telefoon", "TELEFOON"], ["Postcode", "POSTCODE"], ["Kenteken", "KENTEKEN"]] as const) {
      const ws = gevuld(kolom(k, naam));
      expect(ws.filter((w) => typeVan(w) === type).length / ws.length, naam).toBeGreaterThan(0.95);
    }
  });

  it("geboortedatums zijn datums binnen het bereik van het profiel", () => {
    for (const d of gevuld(kolom(k, "Geboortedatum"))) {
      expect(d).toBeInstanceOf(Date);
      expect((d as Date).getUTCFullYear()).toBeGreaterThanOrEqual(1950);
    }
  });

  it("ontbrekende waarden in ongeveer dezelfde verhouding", () => {
    const leeg = kolom(k, "Kenteken").filter((w) => w === null).length / k.rijen;
    expect(leeg).toBeGreaterThan(0.3);
    expect(leeg).toBeLessThan(0.65);
    expect(kolom(k, "Naam").filter((w) => w === null)).toEqual([]);
  });
});

describe("genereer: sleutels en formules", () => {
  const b = genereer(profiel, { seed: 3, schaal: 3 });

  it("elke order verwijst naar een bestaande nepklant", () => {
    const klanten = new Set(kolom(tabel(b, "Klanten"), "KlantID"));
    const verwijzingen = gevuld(kolom(tabel(b, "Orders"), "KlantID"));
    expect(verwijzingen.length).toBe(tabel(b, "Orders").rijen);
    for (const v of verwijzingen) expect(klanten.has(v)).toBe(true);
  });

  it("rekent formulekolommen uit (BTW = ROUND(bedrag*0,21; 2), totaal = bedrag + BTW)", () => {
    const o = tabel(b, "Orders");
    const bedrag = kolom(o, "Bedrag excl.") as number[];
    const btw = kolom(o, "BTW") as number[];
    const totaal = kolom(o, "Totaal") as number[];
    for (let i = 0; i < o.rijen; i++) {
      expect(btw[i]).toBeCloseTo(Math.round(bedrag[i]! * 0.21 * 100) / 100, 6);
      expect(totaal[i]).toBeCloseTo(bedrag[i]! + btw[i]!, 6);
    }
  });
});

function maakBron(n: number, kolommen: Record<string, (i: number) => Celwaarde>): Bron {
  return {
    bestand: "synthetisch.csv",
    soort: "csv",
    tabellen: [{ naam: "t", rijen: n, kolommen: Object.entries(kolommen).map(([naam, f]) => ({ naam, waarden: Array.from({ length: n }, (_, i) => f(i)) })) }],
  };
}

describe("genereer: verdelingen en samenhang", () => {
  faker.seed(11);
  const n = 2000;
  const xs = Array.from({ length: n }, () => faker.number.float({ min: 0, max: 100, fractionDigits: 2 }));
  const regio = Array.from({ length: n }, () => faker.helpers.arrayElement(["noord", "zuid"]));
  const bron = maakBron(n, {
    x: (i) => xs[i]!,
    y: (i) => Math.round((xs[i]! ** 1.5 + faker.number.float({ min: 0, max: 50 })) * 100) / 100,
    regio: (i) => regio[i]!,
    team: (i) => (regio[i] === "noord" ? faker.helpers.weightedArrayElement([{ value: "A", weight: 9 }, { value: "B", weight: 1 }]) : "B"),
    status: () => faker.helpers.weightedArrayElement([{ value: "open", weight: 6 }, { value: "dicht", weight: 3 }, { value: "wacht", weight: 1 }]),
  });
  const p = profileer(bron);
  const s = genereer(p, { seed: 5 });
  const rapport = controleer(bron, s, p);

  it("houdt de correlatie tussen getallen vast (copula)", () => {
    const c = profileer(s).tabellen[0]!.correlaties!;
    expect(c.matrix[0]![1]!).toBeGreaterThan(0.85);
  });

  it("houdt samenhang tussen categorieën vast", () => {
    const kt = profileer(s).tabellen[0]!.kruistabellen!.find((k) => k.a === "regio" && k.b === "team");
    expect(kt!.cramersV).toBeGreaterThan(0.5);
  });

  it("verdelingen per kolom lijken op het origineel", () => {
    const perKolom = Object.fromEntries(rapport.tabellen[0]!.kolommen.map((k) => [k.naam, k]));
    expect(perKolom.x!.ks!).toBeLessThan(0.06);
    expect(perKolom.y!.ks!).toBeLessThan(0.06);
    expect(perKolom.status!.tvd!).toBeLessThan(0.05);
  });

  it("geen synthetische rij is gelijk aan een echte, en de afstand tot echte rijen is niet verdacht klein", () => {
    expect(rapport.tabellen[0]!.gelijkeRijen).toBe(0);
    expect(rapport.tabellen[0]!.dcr.verdacht).toBe(false);
  });
});

describe("controleer op de fixture", () => {
  const s = genereer(profiel, { seed: 9 });
  const r = controleer(echt, s, profiel);

  it("geen echte rijen en geen echte BSN/IBAN/e-mail/telefoon in de uitvoer", () => {
    for (const t of r.tabellen) expect(t.gelijkeRijen, t.naam).toBe(0);
    const harde = r.gedeeldeWaarden.filter((g) => ["BSN", "IBAN", "EMAIL", "TELEFOON"].includes(g.type));
    expect(harde.reduce((a, g) => a + g.aantal, 0)).toBe(0);
    expect(r.oordeel).toMatch(/^(ok|let op)$/);
  });
});

describe("snelheid (acceptatie)", () => {
  it("10.000 rijen: profileren en 10.000 synthetische rijen genereren binnen 10 seconden", () => {
    faker.seed(12);
    const n = 10_000;
    const b = maakBron(n, {
      KlantID: (i) => `K-${String(i + 1).padStart(6, "0")}`,
      Naam: () => faker.person.fullName(),
      "E-mail": () => faker.internet.email(),
      Telefoon: () => `06-${faker.string.numeric(8)}`,
      Leeftijd: () => faker.number.int({ min: 18, max: 90 }),
      Bedrag: () => faker.number.float({ min: 1, max: 5000, fractionDigits: 2 }),
      Score: () => faker.number.float({ min: 0, max: 10, fractionDigits: 1 }),
      Datum: () => faker.date.between({ from: "2020-01-01", to: "2026-01-01" }),
      Segment: () => faker.helpers.arrayElement(["A", "B", "C", "D"]),
      Opmerking: () => faker.lorem.sentence(),
    });
    const t0 = performance.now();
    const p = profileer(b);
    const s = genereer(p, { seed: 1 });
    const ms = performance.now() - t0;
    expect(s.tabellen[0]!.rijen).toBe(10_000);
    expect(ms).toBeLessThan(10_000);
  });

  it("ook vanaf een echt .xlsx-bestand: inlezen + profileren + genereren < 10 s", { timeout: 60_000 }, async () => {
    faker.seed(13);
    const n = 10_000;
    const b = maakBron(n, {
      KlantID: (i) => `K-${String(i + 1).padStart(6, "0")}`,
      Naam: () => faker.person.fullName(),
      "E-mail": () => faker.internet.email(),
      Bedrag: () => faker.number.float({ min: 1, max: 5000, fractionDigits: 2 }),
      Datum: () => faker.date.between({ from: "2020-01-01", to: "2026-01-01" }),
      Segment: () => faker.helpers.arrayElement(["A", "B", "C", "D"]),
    });
    const xlsx = await schrijfXlsx(b);
    const t0 = performance.now();
    const echt10k = await leesXlsx(xlsx, "groot.xlsx");
    const s = genereer(profileer(echt10k), { seed: 1 });
    const ms = performance.now() - t0;
    expect(s.tabellen[0]!.rijen).toBe(10_000);
    expect(ms, `${Math.round(ms)} ms`).toBeLessThan(10_000);
  });
});
