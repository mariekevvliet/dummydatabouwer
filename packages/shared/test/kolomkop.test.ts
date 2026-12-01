import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { herkenKolomkop, kolomVoorstel } from "../src/detect/index.js";
import { WERKBOEK_PAD } from "../../../fixtures/scripts/maak-werkboek.js";

describe("herkenKolomkop", () => {
  it.each([
    ["Naam", "PERSOON", "maskeer-kolom"],
    ["Voornaam", "PERSOON", "maskeer-kolom"],
    ["Achternaam klant", "PERSOON", "maskeer-kolom"],
    ["Contactpersoon", "PERSOON", "maskeer-kolom"],
    ["Full name", "PERSOON", "maskeer-kolom"],
    ["E-mail", "EMAIL", "maskeer-kolom"],
    ["Emailadres", "EMAIL", "maskeer-kolom"],
    ["Telefoonnummer", "TELEFOON", "maskeer-kolom"],
    ["Mobiel", "TELEFOON", "maskeer-kolom"],
    ["Phone", "TELEFOON", "maskeer-kolom"],
    ["BSN", "BSN", "maskeer-kolom"],
    ["Burgerservicenummer", "BSN", "maskeer-kolom"],
    ["IBAN", "IBAN", "maskeer-kolom"],
    ["Rekeningnummer", "IBAN", "maskeer-kolom"],
    ["Adres", "ADRES", "maskeer-kolom"],
    ["Straatnaam", "ADRES", "maskeer-kolom"],
    ["Factuuradres", "ADRES", "maskeer-kolom"],
    ["Postcode", "POSTCODE", "maskeer-kolom"],
    ["Zip code", "POSTCODE", "maskeer-kolom"],
    ["Woonplaats", "PLAATS", "maskeer-kolom"],
    ["City", "PLAATS", "maskeer-kolom"],
    ["Geboortedatum", "DATUM", "maskeer-kolom"],
    ["Date of birth", "DATUM", "maskeer-kolom"],
    ["Kenteken", "KENTEKEN", "maskeer-kolom"],
    ["KvK", "KVK", "maskeer-kolom"],
    ["KvK-nummer", "KVK", "maskeer-kolom"],
    ["Bedrijf", "ORGANISATIE", "maskeer-kolom"],
    ["Bedrijfsnaam", "ORGANISATIE", "maskeer-kolom"],
    ["IP-adres", "IP", "maskeer-kolom"],
    ["KlantID", "ID", "maskeer-kolom"],
    ["Studentnummer", "ID", "maskeer-kolom"],
    ["Gebruikersnaam", "ID", "maskeer-kolom"],
    ["Opmerking", null, "scan"],
    ["Notities", null, "scan"],
    ["Comments", null, "scan"],
    ["Klant", null, "scan"],
    ["Productnaam", null, "laat"],
    ["Bedrag", null, "laat"],
    ["Klant sinds", null, "laat"],
    ["OrderID", null, "laat"],
    ["Status", null, "laat"],
  ])("%s → %s / %s", (kop, type, actie) => {
    const r = herkenKolomkop(kop);
    expect(r.type).toBe(type);
    expect(r.actie).toBe(actie);
    expect(r.reden.length).toBeGreaterThan(0);
  });
});

describe("kolomVoorstel", () => {
  it("herkent een kolom aan de waarden als de kop niets zegt", () => {
    const r = kolomVoorstel("Kolom1", ["jan@voorbeeld.nl", "piet@voorbeeld.nl", "", null, "info@bedrijf.nl"]);
    expect(r).toMatchObject({ type: "EMAIL", actie: "maskeer-kolom" });
  });
  it("stelt scannen voor bij vrije tekst met hier en daar een gegeven", () => {
    const r = kolomVoorstel("Info", ["Prima geleverd, geen klachten", "Terugbellen op 06-12345678 graag", "Alles in orde zo, dank je"]);
    expect(r.actie).toBe("scan");
  });
  it("stelt scannen voor bij lange vrije tekst zonder herkenbare gegevens (namen ziet pas NER)", () => {
    const r = kolomVoorstel("Info", ["Wil graag een afspraak maken volgende week", "Was erg tevreden over de service", "Komt later terug op de offerte"]);
    expect(r.actie).toBe("scan");
  });
  it("laat getallen en categorieën met rust", () => {
    expect(kolomVoorstel("Kolom2", [12.5, 300, 7, 18]).actie).toBe("laat");
    expect(kolomVoorstel("Kolom3", ["Goud", "Zilver", "Brons", "Goud"]).actie).toBe("laat");
  });
  it("vertrouwt een kop die maskeren zegt, ook als de waarden niets herkenbaars hebben", () => {
    expect(kolomVoorstel("Naam", ["Liza Aalbers", "Yinthe Aalbers"])).toMatchObject({ type: "PERSOON", actie: "maskeer-kolom" });
  });

  it("geeft voor elke kolom van de fixture het juiste voorstel", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(WERKBOEK_PAD);
    const verwacht: Record<string, Record<string, [string | null, string]>> = {
      Klanten: {
        KlantID: ["ID", "maskeer-kolom"],
        Naam: ["PERSOON", "maskeer-kolom"],
        "E-mail": ["EMAIL", "maskeer-kolom"],
        Telefoon: ["TELEFOON", "maskeer-kolom"],
        BSN: ["BSN", "maskeer-kolom"],
        IBAN: ["IBAN", "maskeer-kolom"],
        Adres: ["ADRES", "maskeer-kolom"],
        Postcode: ["POSTCODE", "maskeer-kolom"],
        Woonplaats: ["PLAATS", "maskeer-kolom"],
        Geboortedatum: ["DATUM", "maskeer-kolom"],
        Kenteken: ["KENTEKEN", "maskeer-kolom"],
        Bedrijf: ["ORGANISATIE", "maskeer-kolom"],
        KvK: ["KVK", "maskeer-kolom"],
        "Klant sinds": [null, "laat"],
        Segment: [null, "laat"],
        Opmerking: [null, "scan"],
      },
      Orders: {
        OrderID: [null, "laat"],
        KlantID: ["ID", "maskeer-kolom"],
        Datum: [null, "laat"],
        "Bedrag excl.": [null, "laat"],
        BTW: [null, "laat"],
        Totaal: [null, "laat"],
        Status: [null, "laat"],
        Contactpersoon: ["PERSOON", "maskeer-kolom"],
      },
    };
    for (const [blad, kolommen] of Object.entries(verwacht)) {
      const ws = wb.getWorksheet(blad)!;
      ws.getRow(1).eachCell((cel, kolNr) => {
        const kop = String(cel.value);
        const waarden: unknown[] = [];
        ws.getColumn(kolNr).eachCell((c, rij) => {
          if (rij > 1) waarden.push(c.value);
        });
        const r = kolomVoorstel(kop, waarden);
        expect([r.type, r.actie], `${blad}!${kop}: ${r.reden}`).toEqual(kolommen[kop]);
      });
    }
  });
});
