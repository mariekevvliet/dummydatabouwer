import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { fakerNL as faker } from "@faker-js/faker";
import { leesXlsx, type Bron, type Celwaarde } from "@dummydatabouwer/shared";
import { MANIFEST_PAD, WERKBOEK_PAD, type Manifest } from "../../../fixtures/scripts/maak-werkboek.js";
import { profileer, schemaVoorClaude, type KolomProfiel, type Profiel } from "../src/index.js";

const bron = await leesXlsx(new Uint8Array(await readFile(WERKBOEK_PAD)), "klantenbestand.xlsx");
const manifest = JSON.parse(await readFile(MANIFEST_PAD, "utf8")) as Manifest;
const profiel = profileer(bron);
const kol = (tabel: string, naam: string): KolomProfiel => {
  const t = profiel.tabellen.find((x) => x.naam === tabel)!;
  return t.kolommen.find((k) => k.naam === naam)!;
};

describe("profileer: kolomtypen op de fixture", () => {
  it("heeft het juiste formaat en alle tabellen", () => {
    expect(profiel.formaat).toBe("dummydatabouwer/profiel");
    expect(profiel.tabellen.map((t) => t.naam)).toEqual(bron.tabellen.map((t) => t.naam));
    expect(profiel.tabellen[0]!.rijen).toBe(25);
  });

  it("herkent identifiers met hun vorm", () => {
    expect(kol("Klanten", "KlantID")).toMatchObject({ soort: "identifier", persoonsgegeven: "ID", identifier: { prefix: "KL-", cijfers: 5 } });
    expect(kol("Orders", "OrderID")).toMatchObject({ soort: "identifier", identifier: { prefix: "ORD-", cijfers: 4 } });
    expect(kol("Orders", "OrderID").persoonsgegeven).toBeUndefined();
  });

  it("markeert persoonsgegevens, ook in een verborgen kolom", () => {
    expect(kol("Klanten", "Naam").persoonsgegeven).toBe("PERSOON");
    expect(kol("Klanten", "E-mail").persoonsgegeven).toBe("EMAIL");
    expect(kol("Klanten", "BSN")).toMatchObject({ persoonsgegeven: "BSN", verborgen: true });
    expect(kol("Klanten", "Geboortedatum")).toMatchObject({ soort: "datum", persoonsgegeven: "DATUM" });
    expect(kol("Klanten", "Opmerking")).toMatchObject({ soort: "tekst", vrijeTekst: true });
  });

  it("meet ontbrekende waarden", () => {
    const k = kol("Klanten", "Kenteken");
    expect(k.ontbrekend).toBeGreaterThan(0.3);
    expect(k.ontbrekend).toBeLessThan(0.7);
    expect(kol("Klanten", "Naam").ontbrekend).toBe(0);
  });

  it("geeft getallen kwantielen en een histogram", () => {
    const k = kol("Orders", "Bedrag excl.");
    expect(k.soort).toBe("decimaal");
    const q = k.numeriek!.kwantielen;
    expect(q).toHaveLength(21);
    for (let i = 1; i < q.length; i++) expect(q[i]!).toBeGreaterThanOrEqual(q[i - 1]!);
    expect(k.numeriek!.histogram.aantallen.reduce((a, b) => a + b, 0)).toBe(60);
    expect(k.numeriek!.decimalen).toBe(2);
  });

  it("onthoudt formules", () => {
    expect(kol("Orders", "BTW").formule).toBe("ROUND(D{r}*0.21,2)");
  });

  it("geeft datums een verdeling per maand en weekdag", () => {
    const k = kol("Orders", "Datum");
    expect(k.soort).toBe("datum");
    expect(k.datum!.perMaand.reduce((a, b) => a + b, 0)).toBe(60);
    expect(k.datum!.perWeekdag).toHaveLength(7);
  });

  it("voegt zeldzame categorieën samen tot Overig (k=5)", () => {
    for (const naam of ["Segment"]) {
      const k = kol("Klanten", naam);
      expect(k.soort).toBe("categorie");
      expect(k.categorieen!.reduce((a, c) => a + c.aantal, 0)).toBe(k.aantal);
      for (const c of k.categorieen!) expect(c.aantal).toBeGreaterThanOrEqual(5);
    }
    expect(kol("Orders", "Status").categorieen!.map((c) => c.waarde).sort()).toEqual(["Betaald", "Geannuleerd", "Open", "Verzonden"]);
  });

  it("vindt de sleutel tussen Orders en Klanten", () => {
    const s = profiel.sleutels.find((x) => x.van.tabel === "Orders" && x.van.kolom === "KlantID");
    expect(s).toMatchObject({ naar: { tabel: "Klanten", kolom: "KlantID" }, dekking: 1 });
    expect(s!.perOuder.gemiddeld).toBeCloseTo(60 / 25, 5);
  });
});

describe("profileer: privacy", () => {
  it("profile.json bevat geen enkel geplant persoonsgegeven en geen vrije tekst", () => {
    // Tabelnamen gaan letterlijk mee (anders klopt de uitvoer niet). Een naam in een tabbladnaam
    // ziet de regex-laag niet; daarvoor is hernoemen, zie de volgende test.
    const json = JSON.stringify(profiel);
    const gelekt = manifest.geplant
      .filter((g) => g.waar.soort !== "tabbladnaam")
      .filter((g) => g.waarde.length >= 3 && json.includes(g.waarde))
      .map((g) => `${g.type}:${g.waarde}`);
    expect(gelekt).toEqual([]);
    const klanten = bron.tabellen[0]!;
    for (const t of klanten.kolommen.find((k) => k.naam === "Opmerking")!.waarden) {
      if (typeof t === "string" && t.length > 12) expect(json).not.toContain(t);
    }
  });

  it("kan tabellen hernoemen, en waarschuwt dat namen letterlijk meegaan", () => {
    const dossier = bron.tabellen[2]!.naam;
    const p = profileer(bron, { hernoem: { [dossier]: "Dossier" } });
    expect(p.tabellen.map((t) => t.naam)).toEqual(["Klanten", "Orders", "Dossier"]);
    expect(JSON.stringify(p)).not.toContain(dossier);
    expect(profiel.waarschuwingen.join(" ")).toMatch(/tabel- en kolomnamen/i);
  });

  it("rondt datums van persoonsgegevens af op de maand", () => {
    const d = kol("Klanten", "Geboortedatum").datum!;
    expect(d.min.endsWith("-01")).toBe(true);
    expect(d.max.endsWith("-01")).toBe(true);
    for (const q of d.kwantielen) expect(q.endsWith("-01")).toBe(true);
  });
});

function maakBron(n: number, kolommen: Record<string, (i: number) => Celwaarde>): Bron {
  return {
    bestand: "synthetisch.csv",
    soort: "csv",
    tabellen: [
      {
        naam: "t",
        rijen: n,
        kolommen: Object.entries(kolommen).map(([naam, f]) => ({ naam, waarden: Array.from({ length: n }, (_, i) => f(i)) })),
      },
    ],
  };
}

describe("profileer: relaties binnen een tabel", () => {
  it("meet correlaties tussen getallen (normal scores)", () => {
    faker.seed(3);
    const xs = Array.from({ length: 500 }, () => faker.number.float({ min: 0, max: 100 }));
    const p = profileer(
      maakBron(500, {
        x: (i) => xs[i]!,
        y: (i) => 2 * xs[i]! + faker.number.float({ min: -5, max: 5 }),
        z: () => faker.number.float({ min: 0, max: 1 }),
      }),
    );
    const c = p.tabellen[0]!.correlaties!;
    expect(c.kolommen).toEqual(["x", "y", "z"]);
    expect(c.matrix[0]![1]!).toBeGreaterThan(0.9);
    expect(Math.abs(c.matrix[0]![2]!)).toBeLessThan(0.15);
    expect(c.matrix[1]![1]!).toBeCloseTo(1, 6);
  });

  it("maakt kruistabellen bij samenhangende categorieën en onderdrukt kleine cellen", () => {
    faker.seed(4);
    const a = Array.from({ length: 400 }, () => faker.helpers.arrayElement(["noord", "zuid"]));
    const p = profileer(
      maakBron(400, {
        regio: (i) => a[i]!,
        team: (i) => (a[i] === "noord" ? faker.helpers.weightedArrayElement([{ value: "A", weight: 9 }, { value: "B", weight: 1 }]) : "B"),
      }),
    );
    const kt = p.tabellen[0]!.kruistabellen!;
    expect(kt).toHaveLength(1);
    expect(kt[0]!.cramersV).toBeGreaterThan(0.5);
    const zuidA = kt[0]!.aantallen[kt[0]!.rijen.indexOf("zuid")]![kt[0]!.kolommen.indexOf("A")];
    expect(zuidA === null || zuidA === 0).toBe(true);
  });
});

describe("profileer: snelheid", () => {
  it("profileert 10.000 rijen × 10 kolommen ruim binnen de tijd", () => {
    faker.seed(5);
    const n = 10_000;
    const b = maakBron(n, {
      id: (i) => `K-${String(i).padStart(6, "0")}`,
      naam: () => faker.person.fullName(),
      email: () => faker.internet.email(),
      leeftijd: () => faker.number.int({ min: 18, max: 90 }),
      bedrag: () => faker.number.float({ min: 1, max: 5000, fractionDigits: 2 }),
      score: () => faker.number.float({ min: 0, max: 10 }),
      datum: () => faker.date.between({ from: "2020-01-01", to: "2026-01-01" }),
      segment: () => faker.helpers.arrayElement(["A", "B", "C", "D"]),
      actief: () => faker.datatype.boolean(),
      opmerking: () => faker.lorem.sentence(),
    });
    const t0 = performance.now();
    const p: Profiel = profileer(b);
    const ms = performance.now() - t0;
    expect(p.tabellen[0]!.kolommen.find((k) => k.naam === "actief")!.soort).toBe("boolean");
    expect(ms).toBeLessThan(4000);
  });
});

describe("schemaVoorClaude", () => {
  const md = schemaVoorClaude(profiel);
  it("beschrijft tabellen, kolommen en koppelingen", () => {
    expect(md).toMatch(/## Klanten \(25 rijen\)/);
    expect(md).toMatch(/\| KlantID \| identifier/);
    expect(md).toMatch(/Orders\.KlantID → Klanten\.KlantID/);
    expect(md).toMatch(/ROUND\(D\{r\}\*0\.21,2\)/);
  });
  it("bevat geen persoonsgegevens", () => {
    // Tabbladnamen uitgezonderd: die gaan letterlijk mee tenzij je hernoemt (zie privacytest hierboven).
    expect(manifest.geplant.filter((g) => g.waar.soort !== "tabbladnaam" && g.waarde.length >= 3 && md.includes(g.waarde))).toEqual([]);
  });
});
